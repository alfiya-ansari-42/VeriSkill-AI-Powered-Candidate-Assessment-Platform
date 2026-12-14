from io import BytesIO
from xml.sax.saxutils import escape

from fastapi import APIRouter, Header, HTTPException
from fastapi.responses import StreamingResponse
from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_LEFT, TA_RIGHT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import mm
from reportlab.pdfbase.pdfmetrics import stringWidth
from reportlab.platypus import (
    SimpleDocTemplate,
    Paragraph,
    Spacer,
    Table,
    TableStyle,
    PageBreak,
    KeepTogether,
    HRFlowable,
)

from app.services.company_dashboard_store import list_candidates, get_candidate

router = APIRouter(prefix="/company", tags=["Company Dashboard"])
COMPANY_IDENTIFIER = "4242"  # Demo access gate requested by the project owner.

# VeriSkill report palette. Kept local to this report so no application-wide
# styling or other report-generation behaviour is changed.
NAVY = colors.HexColor("#142B4A")
BLUE = colors.HexColor("#2563EB")
BLUE_PALE = colors.HexColor("#EFF5FF")
INK = colors.HexColor("#172033")
MUTED = colors.HexColor("#64748B")
BORDER = colors.HexColor("#DCE3ED")
SURFACE = colors.HexColor("#F6F8FC")
TEAL = colors.HexColor("#0F766E")
TEAL_PALE = colors.HexColor("#E8F7F4")


def _authorize(code: str | None) -> None:
    if code != COMPANY_IDENTIFIER:
        raise HTTPException(status_code=401, detail="Company verification is required.")


def _text(value, fallback="Not provided") -> str:
    if value is None or value == "":
        value = fallback
    return escape(str(value)).replace("\n", "<br/>")


def _p(value, style, fallback="Not provided"):
    return Paragraph(_text(value, fallback), style)


def _draw_page_chrome(canvas, doc):
    """Draw a restrained running header and footer on every PDF page."""
    canvas.saveState()
    page_width, page_height = A4

    canvas.setStrokeColor(BORDER)
    canvas.setLineWidth(0.55)
    canvas.line(doc.leftMargin, page_height - 11 * mm,
                page_width - doc.rightMargin, page_height - 11 * mm)

    canvas.setFont("Helvetica-Bold", 7.5)
    canvas.setFillColor(NAVY)
    canvas.drawString(doc.leftMargin, page_height - 8.5 * mm, "VERISKILL")
    canvas.setFont("Helvetica", 7.5)
    canvas.setFillColor(MUTED)
    canvas.drawRightString(page_width - doc.rightMargin,
                           page_height - 8.5 * mm,
                           "CONFIDENTIAL · CANDIDATE ASSESSMENT")

    canvas.setStrokeColor(BORDER)
    canvas.line(doc.leftMargin, 11 * mm,
                page_width - doc.rightMargin, 11 * mm)
    canvas.setFont("Helvetica", 7.5)
    canvas.setFillColor(MUTED)
    canvas.drawString(doc.leftMargin, 7.5 * mm,
                      "Evidence-based interview assessment")
    canvas.drawRightString(page_width - doc.rightMargin, 7.5 * mm,
                           f"Page {doc.page}")
    canvas.restoreState()


def _section(title, styles, eyebrow=None):
    parts = []
    if eyebrow:
        parts.append(Paragraph(_text(eyebrow.upper()), styles["VEyebrow"]))
    parts.append(Paragraph(_text(title), styles["VSection"]))
    return parts


def _bullet_items(items, styles, empty_text="Not provided"):
    if not items:
        items = [empty_text]
    result = []
    for item in items:
        result.append(Paragraph(
            f'<font color="#2563EB">&#8226;</font>&nbsp;&nbsp;{_text(item)}',
            styles["VBody"]
        ))
    return result


def _base_table_style(header=True, alternate=True, padding=7):
    commands = [
        ("GRID", (0, 0), (-1, -1), 0.45, BORDER),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LEFTPADDING", (0, 0), (-1, -1), padding),
        ("RIGHTPADDING", (0, 0), (-1, -1), padding),
        ("TOPPADDING", (0, 0), (-1, -1), padding),
        ("BOTTOMPADDING", (0, 0), (-1, -1), padding),
    ]
    if header:
        commands.extend([
            ("BACKGROUND", (0, 0), (-1, 0), NAVY),
            ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ])
    if alternate:
        commands.append(("ROWBACKGROUNDS", (0, 1), (-1, -1),
                         [colors.white, SURFACE]))
    return TableStyle(commands)


@router.post("/verify")
def verify_company(request: dict):
    if str(request.get("identifier", "")) != COMPANY_IDENTIFIER:
        raise HTTPException(status_code=401, detail="The company identifier is incorrect.")
    return {"verified": True, "message": "Company access verified."}


@router.get("/candidates")
def company_candidates(x_company_identifier: str | None = Header(default=None)):
    _authorize(x_company_identifier)
    return {"candidates": list_candidates()}


@router.get("/candidates/{session_id}/report")
def download_candidate_report(session_id: str, x_company_identifier: str | None = Header(default=None)):
    _authorize(x_company_identifier)
    candidate = get_candidate(session_id)
    if candidate is None:
        raise HTTPException(status_code=404, detail="Candidate report was not found.")

    evaluation = candidate["evaluation"] or {}
    transcript = candidate.get("transcript") or []
    buffer = BytesIO()

    doc = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        rightMargin=18 * mm,
        leftMargin=18 * mm,
        topMargin=18 * mm,
        bottomMargin=18 * mm,
        title=f"VeriSkill Candidate Assessment - {candidate.get('candidate_name', 'Candidate')}",
        author="VeriSkill",
        subject="Evidence-based AI interview evaluation",
    )

    styles = getSampleStyleSheet()
    styles.add(ParagraphStyle(
        name="VBrand", parent=styles["Title"], fontName="Helvetica-Bold",
        fontSize=23, leading=27, alignment=TA_LEFT, textColor=NAVY,
        spaceAfter=2,
    ))
    styles.add(ParagraphStyle(
        name="VSubtitle", parent=styles["Normal"], fontName="Helvetica",
        fontSize=9, leading=13, textColor=MUTED, spaceAfter=2,
    ))
    styles.add(ParagraphStyle(
        name="VEyebrow", parent=styles["Normal"], fontName="Helvetica-Bold",
        fontSize=7.5, leading=10, textColor=BLUE, tracking=0.8,
        spaceBefore=1, spaceAfter=3,
    ))
    styles.add(ParagraphStyle(
        name="VSection", parent=styles["Heading2"], fontName="Helvetica-Bold",
        fontSize=13, leading=16, textColor=NAVY,
        spaceBefore=9, spaceAfter=6, keepWithNext=True,
    ))
    styles.add(ParagraphStyle(
        name="VSubheading", parent=styles["Heading3"], fontName="Helvetica-Bold",
        fontSize=9.5, leading=12, textColor=INK,
        spaceBefore=5, spaceAfter=3, keepWithNext=True,
    ))
    styles.add(ParagraphStyle(
        name="VBody", parent=styles["BodyText"], fontName="Helvetica",
        fontSize=8.6, leading=12.2, textColor=INK, spaceAfter=4,
        splitLongWords=1,
    ))
    styles.add(ParagraphStyle(
        name="VSmall", parent=styles["BodyText"], fontName="Helvetica",
        fontSize=7.5, leading=10, textColor=MUTED, spaceAfter=2,
        splitLongWords=1,
    ))
    styles.add(ParagraphStyle(
        name="VTable", parent=styles["BodyText"], fontName="Helvetica",
        fontSize=7.6, leading=10.2, textColor=INK, spaceAfter=0,
        splitLongWords=1,
    ))
    styles.add(ParagraphStyle(
        name="VTableHeader", parent=styles["BodyText"], fontName="Helvetica-Bold",
        fontSize=7.5, leading=9.5, textColor=colors.white, spaceAfter=0,
        splitLongWords=1,
    ))
    styles.add(ParagraphStyle(
        name="VTableScore", parent=styles["BodyText"], fontName="Helvetica-Bold",
        fontSize=7.8, leading=10, textColor=NAVY, alignment=TA_CENTER,
        spaceAfter=0,
    ))
    styles.add(ParagraphStyle(
        name="VMetaLabel", parent=styles["BodyText"], fontName="Helvetica-Bold",
        fontSize=7.2, leading=9, textColor=MUTED, spaceAfter=2,
    ))
    styles.add(ParagraphStyle(
        name="VMetaValue", parent=styles["BodyText"], fontName="Helvetica-Bold",
        fontSize=8.5, leading=11, textColor=INK, spaceAfter=0,
        splitLongWords=1,
    ))
    styles.add(ParagraphStyle(
        name="VScore", parent=styles["BodyText"], fontName="Helvetica-Bold",
        fontSize=27, leading=30, textColor=colors.white, alignment=TA_CENTER,
        spaceAfter=1,
    ))
    styles.add(ParagraphStyle(
        name="VScoreCaption", parent=styles["BodyText"], fontName="Helvetica-Bold",
        fontSize=7.2, leading=9, textColor=colors.HexColor("#DCEAFE"),
        alignment=TA_CENTER, spaceAfter=0,
    ))
    styles.add(ParagraphStyle(
        name="VTranscriptRole", parent=styles["BodyText"], fontName="Helvetica-Bold",
        fontSize=7, leading=9, textColor=BLUE, spaceAfter=3,
    ))

    story = []
    candidate_name = candidate.get("candidate_name") or "Candidate"
    job_title = candidate.get("job_title") or "Not provided"
    completed_at = candidate.get("completed_at") or "Not provided"
    invitation_code = candidate.get("invitation_code") or "Not provided"
    score = candidate.get("score", 0) or 0

    # ------------------------------------------------------------------
    # PAGE 1 — candidate overview and executive summary
    # ------------------------------------------------------------------
    story.append(Paragraph("VERISKILL", styles["VBrand"]))
    story.append(Paragraph("CANDIDATE ASSESSMENT REPORT", styles["VEyebrow"]))
    story.append(Paragraph(
        "Evidence-based interview evaluation · Prepared for the hiring team",
        styles["VSubtitle"]
    ))
    story.append(Spacer(1, 7))
    story.append(HRFlowable(width="100%", thickness=1.2, color=BLUE, spaceAfter=10))

    story.extend(_section("Candidate overview", styles))
    meta_cells = [
        [Paragraph("CANDIDATE", styles["VMetaLabel"]),
         Paragraph("TARGET ROLE", styles["VMetaLabel"])],
        [Paragraph(_text(candidate_name), styles["VMetaValue"]),
         Paragraph(_text(job_title), styles["VMetaValue"])],
        [Paragraph("INTERVIEW COMPLETED", styles["VMetaLabel"]),
         Paragraph("INVITATION REFERENCE", styles["VMetaLabel"])],
        [Paragraph(_text(completed_at), styles["VMetaValue"]),
         Paragraph(_text(invitation_code), styles["VMetaValue"])],
    ]
    meta_table = Table(meta_cells, colWidths=[87 * mm, 87 * mm])
    meta_table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), SURFACE),
        ("BOX", (0, 0), (-1, -1), 0.6, BORDER),
        ("INNERGRID", (0, 0), (-1, -1), 0.4, BORDER),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LEFTPADDING", (0, 0), (-1, -1), 9),
        ("RIGHTPADDING", (0, 0), (-1, -1), 9),
        ("TOPPADDING", (0, 0), (-1, -1), 6),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
    ]))
    story.append(meta_table)

    story.extend(_section("Interview result", styles))
    score_block = Table([[
        [Paragraph(f"{float(score):.1f}<font size='12'>/100</font>", styles["VScore"]),
         Paragraph("INTERVIEW SCORE", styles["VScoreCaption"])],
        [Paragraph("OVERALL EVALUATION", styles["VEyebrow"]),
         _p(evaluation.get("summary", "No overall evaluation was provided."), styles["VBody"])]
    ]], colWidths=[49 * mm, 125 * mm])
    score_block.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (0, 0), NAVY),
        ("BACKGROUND", (1, 0), (1, 0), BLUE_PALE),
        ("BOX", (0, 0), (-1, -1), 0.6, BORDER),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("LEFTPADDING", (0, 0), (-1, -1), 10),
        ("RIGHTPADDING", (0, 0), (-1, -1), 10),
        ("TOPPADDING", (0, 0), (-1, -1), 10),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 10),
    ]))
    story.append(score_block)

    strengths = evaluation.get("strengths") or []
    development = evaluation.get("development_areas") or []
    story.extend(_section("Key observations", styles))
    observations = Table([[
        [Paragraph("STRENGTHS", styles["VEyebrow"])] + _bullet_items(strengths, styles),
        [Paragraph("AREAS FOR DEVELOPMENT", styles["VEyebrow"])] + _bullet_items(development, styles),
    ]], colWidths=[87 * mm, 87 * mm])
    observations.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (0, 0), TEAL_PALE),
        ("BACKGROUND", (1, 0), (1, 0), SURFACE),
        ("BOX", (0, 0), (-1, -1), 0.55, BORDER),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LEFTPADDING", (0, 0), (-1, -1), 9),
        ("RIGHTPADDING", (0, 0), (-1, -1), 9),
        ("TOPPADDING", (0, 0), (-1, -1), 8),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
    ]))
    story.append(observations)
    story.append(Spacer(1, 7))
    story.append(Paragraph(
        "This report summarizes evidence available in the interview transcript. "
        "It should support, not replace, human review and recruitment judgment.",
        styles["VSmall"]
    ))

    # ------------------------------------------------------------------
    # PAGE 2 — structured evidence, dimensions, and declared skills
    # ------------------------------------------------------------------
    story.append(PageBreak())
    story.extend(_section("Detailed interview assessment", styles,
                          eyebrow="Assessment evidence"))

    round_feedback = evaluation.get("round_feedback") or []
    if round_feedback:
        for item in round_feedback:
            round_title = item.get("round") or "Interview round"
            evidence = item.get("evidence") or "No evidence summary provided."
            observations_text = item.get("observations") or "No additional observations provided."
            round_card = Table([[
                [Paragraph(_text(round_title), styles["VSubheading"]),
                 Paragraph(_text(evidence), styles["VBody"]),
                 Paragraph(_text(observations_text), styles["VSmall"])]
            ]], colWidths=[174 * mm])
            round_card.setStyle(TableStyle([
                ("BACKGROUND", (0, 0), (-1, -1), SURFACE),
                ("BOX", (0, 0), (-1, -1), 0.5, BORDER),
                ("LINEBEFORE", (0, 0), (0, -1), 2.2, BLUE),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("LEFTPADDING", (0, 0), (-1, -1), 9),
                ("RIGHTPADDING", (0, 0), (-1, -1), 9),
                ("TOPPADDING", (0, 0), (-1, -1), 5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
            ]))
            story.append(KeepTogether([round_card, Spacer(1, 5)]))
    else:
        story.append(_p("No round-by-round feedback was provided.", styles["VBody"]))

    dimensions = evaluation.get("dimension_scores") or []
    story.extend(_section("Evaluation dimensions", styles))
    if dimensions:
        dim_rows = [[
            Paragraph("DIMENSION", styles["VTableHeader"]),
            Paragraph("SCORE", styles["VTableHeader"]),
            Paragraph("EVIDENCE AND OBSERVATIONS", styles["VTableHeader"]),
        ]]
        for item in dimensions:
            dim_rows.append([
                _p(item.get("dimension", "Not specified"), styles["VTable"]),
                Paragraph(
                    f'{_text(item.get("score", 0))}/{_text(item.get("maximum_score", 0))}',
                    styles["VTableScore"]
                ),
                _p(item.get("evidence", "No evidence provided."), styles["VTable"]),
            ])
        dim_table = Table(
            dim_rows,
            colWidths=[48 * mm, 23 * mm, 103 * mm],
            repeatRows=1,
            hAlign="LEFT",
            splitByRow=1,
        )
        dim_table.setStyle(_base_table_style(header=True, padding=7))
        story.append(dim_table)
    else:
        story.append(_p("No evaluation dimensions were provided.", styles["VBody"]))

    skill_observations = evaluation.get("skill_observations") or []
    story.extend(_section("Declared versus observed skills", styles))
    if skill_observations:
        skill_rows = [[
            Paragraph("SKILL", styles["VTableHeader"]),
            Paragraph("DECLARED LEVEL", styles["VTableHeader"]),
            Paragraph("EVIDENCE STRENGTH", styles["VTableHeader"]),
            Paragraph("OBSERVED EVIDENCE", styles["VTableHeader"]),
        ]]
        for item in skill_observations:
            skill_rows.append([
                _p(item.get("skill", "Not specified"), styles["VTable"]),
                _p(item.get("declared_level", "Not provided"), styles["VTable"]),
                _p(item.get("evidence_strength", "Not provided"), styles["VTable"]),
                _p(item.get("observed_evidence", "No observed evidence provided."), styles["VTable"]),
            ])
        skill_table = Table(
            skill_rows,
            colWidths=[34 * mm, 31 * mm, 38 * mm, 71 * mm],
            repeatRows=1,
            hAlign="LEFT",
            splitByRow=1,
        )
        skill_table.setStyle(_base_table_style(header=True, padding=6))
        story.append(skill_table)
    else:
        story.append(_p("No skill observations were provided.", styles["VBody"]))

    if evaluation.get("transcription_caveat"):
        story.extend(_section("Transcription and evidence note", styles))
        caveat = Table([[_p(evaluation["transcription_caveat"], styles["VBody"])]],
                       colWidths=[174 * mm])
        caveat.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor("#FFF8E8")),
            ("BOX", (0, 0), (-1, -1), 0.55, colors.HexColor("#F2D7A0")),
            ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ("LEFTPADDING", (0, 0), (-1, -1), 9),
            ("RIGHTPADDING", (0, 0), (-1, -1), 9),
            ("TOPPADDING", (0, 0), (-1, -1), 7),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
        ]))
        story.append(caveat)

    # ------------------------------------------------------------------
    # APPENDIX — complete transcript, separated from the decision summary
    # ------------------------------------------------------------------
    if transcript:
        story.append(PageBreak())
        story.extend(_section("Complete interview transcript", styles,
                              eyebrow="Appendix · Source evidence"))
        story.append(Paragraph(
            "The following transcript is included for review and traceability. "
            "The evaluation above is based on the content available here.",
            styles["VSmall"]
        ))
        story.append(Spacer(1, 6))

        for index, turn in enumerate(transcript):
            role = "AI INTERVIEWER" if turn.get("role") == "interviewer" else "CANDIDATE"
            role_color = BLUE if role == "AI INTERVIEWER" else TEAL
            role_style = ParagraphStyle(
                name=f"VTranscriptRole{index}",
                parent=styles["VTranscriptRole"],
                textColor=role_color,
            )
            message = Table([[
                [Paragraph(role, role_style),
                 Paragraph(_text(turn.get("content", "")), styles["VBody"])]
            ]], colWidths=[174 * mm])
            message.setStyle(TableStyle([
                ("BACKGROUND", (0, 0), (-1, -1),
                 BLUE_PALE if role == "AI INTERVIEWER" else TEAL_PALE),
                ("BOX", (0, 0), (-1, -1), 0.45, BORDER),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("LEFTPADDING", (0, 0), (-1, -1), 9),
                ("RIGHTPADDING", (0, 0), (-1, -1), 9),
                ("TOPPADDING", (0, 0), (-1, -1), 6),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
            ]))
            story.append(message)
            story.append(Spacer(1, 5))

    story.append(Spacer(1, 8))
    story.append(HRFlowable(width="100%", thickness=0.6, color=BORDER, spaceAfter=5))
    story.append(Paragraph(
        "Generated by VeriSkill · AI-powered competency verification. "
        "This assessment is intended to inform structured human review and should not be used as the sole basis for a hiring decision.",
        styles["VSmall"]
    ))

    doc.build(story, onFirstPage=_draw_page_chrome, onLaterPages=_draw_page_chrome)
    buffer.seek(0)

    safe_name = "".join(
        character if character.isalnum() or character in "-_" else "_"
        for character in candidate_name
    ) or "Candidate"
    return StreamingResponse(buffer, media_type="application/pdf", headers={
        "Content-Disposition": f'attachment; filename="VeriSkill_{safe_name}_Assessment.pdf"'
    })
