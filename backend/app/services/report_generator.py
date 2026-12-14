
from io import BytesIO
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import mm
from reportlab.platypus import (
    SimpleDocTemplate,
    Paragraph,
    Spacer,
    Table,
    TableStyle,
    HRFlowable,
)


def safe_text(value):
    if value is None:
        return "Not provided"
    return escape(str(value))


def paragraph(value, style):
    return Paragraph(safe_text(value), style)


def make_bullet_list(items, style):
    if not items:
        return [Paragraph("None provided", style)]

    return [
        Paragraph(f"&bull; {safe_text(item)}", style)
        for item in items
    ]


def create_competency_report(
    candidate_name,
    candidate_email,
    company_name,
    job_title,
    resume_analysis,
    matching_result,
    assessment,
    evaluation_result
):
    buffer = BytesIO()

    document = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        rightMargin=18 * mm,
        leftMargin=18 * mm,
        topMargin=18 * mm,
        bottomMargin=18 * mm
    )

    styles = getSampleStyleSheet()

    styles.add(ParagraphStyle(
        name="ReportTitle",
        parent=styles["Title"],
        fontSize=22,
        leading=28,
        alignment=TA_CENTER,
        textColor=colors.HexColor("#17365D"),
        spaceAfter=8
    ))

    styles.add(ParagraphStyle(
        name="SectionHeading",
        parent=styles["Heading2"],
        fontSize=13,
        leading=17,
        textColor=colors.HexColor("#17365D"),
        spaceBefore=12,
        spaceAfter=7
    ))

    styles.add(ParagraphStyle(
        name="SmallBody",
        parent=styles["BodyText"],
        fontSize=9,
        leading=13,
        spaceAfter=4
    ))

    styles.add(ParagraphStyle(
        name="TableText",
        parent=styles["BodyText"],
        fontSize=8,
        leading=11
    ))

    story = []

    # Extract report information
    candidate_skills = resume_analysis.get("skills", [])
    categories = resume_analysis.get("categories", {})

    matched = matching_result.get("matched_skills", [])
    partially_matched = matching_result.get(
        "partially_matched_skills", []
    )
    missing = matching_result.get("missing_skills", [])

    matching_percentage = matching_result.get(
        "overall_match_percentage"
    )

    assessment_percentage = evaluation_result.get(
        "overall_percentage", 0
    )

    total_score = evaluation_result.get("total_score", 0)
    maximum_score = evaluation_result.get("maximum_score", 0)

    # Calculate an overall score transparently
    if matching_percentage is not None:
        overall_score = round(
            (float(matching_percentage) * 0.4)
            + (float(assessment_percentage) * 0.6),
            2
        )
        score_basis = (
            "40% skill match + 60% assessment performance"
        )
    else:
        overall_score = float(assessment_percentage)
        score_basis = "Assessment performance only; skill match unavailable"

    if overall_score >= 85:
        recommendation = "Strongly Recommended"
    elif overall_score >= 70:
        recommendation = "Recommended for Further Interview"
    elif overall_score >= 50:
        recommendation = "Further Evaluation Required"
    else:
        recommendation = "Not Recommended at This Stage"

    # Title
    story.append(Paragraph(
        "VERISKILL",
        styles["ReportTitle"]
    ))

    story.append(Paragraph(
        "Candidate Competency Report",
        styles["Heading2"]
    ))

    story.append(Paragraph(
        "Verify Skills. Discover Potential.",
        styles["SmallBody"]
    ))

    story.append(HRFlowable(
        width="100%",
        thickness=1,
        color=colors.HexColor("#17365D"),
        spaceAfter=12
    ))

    # Candidate information
    story.append(Paragraph(
        "1. Candidate Information",
        styles["SectionHeading"]
    ))

    candidate_data = [
        ["Candidate", candidate_name or "Not provided"],
        ["Email", candidate_email or "Not provided"],
        ["Position", job_title or "Not provided"],
        ["Company", company_name or "Not provided"],
        ["Assessment ID", assessment.get("assessment_id", "Not provided")]
    ]

    candidate_table = Table(
        candidate_data,
        colWidths=[45 * mm, 125 * mm]
    )

    candidate_table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (0, -1), colors.HexColor("#EAF0F8")),
        ("TEXTCOLOR", (0, 0), (0, -1), colors.HexColor("#17365D")),
        ("FONTNAME", (0, 0), (-1, -1), "Helvetica"),
        ("FONTSIZE", (0, 0), (-1, -1), 9),
        ("GRID", (0, 0), (-1, -1), 0.4, colors.lightgrey),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LEFTPADDING", (0, 0), (-1, -1), 7),
        ("RIGHTPADDING", (0, 0), (-1, -1), 7),
        ("TOPPADDING", (0, 0), (-1, -1), 6),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 6)
    ]))

    story.append(candidate_table)

    # Overall result
    story.append(Paragraph(
        "2. Overall Competency Summary",
        styles["SectionHeading"]
    ))

    summary_data = [
        ["Skill Match", (
            f"{matching_percentage}%"
            if matching_percentage is not None
            else "Not available"
        )],
        ["Assessment Score", f"{total_score}/{maximum_score}"],
        ["Assessment Percentage", f"{assessment_percentage}%"],
        ["Overall Score", f"{overall_score}%"],
        ["Recommendation", recommendation]
    ]

    summary_table = Table(
        summary_data,
        colWidths=[65 * mm, 105 * mm]
    )

    summary_table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (0, -1), colors.HexColor("#EAF0F8")),
        ("BACKGROUND", (1, 3), (1, 3), colors.HexColor("#DCEBDD")),
        ("FONTNAME", (0, 0), (-1, -1), "Helvetica"),
        ("FONTSIZE", (0, 0), (-1, -1), 9),
        ("GRID", (0, 0), (-1, -1), 0.4, colors.lightgrey),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("LEFTPADDING", (0, 0), (-1, -1), 7),
        ("TOPPADDING", (0, 0), (-1, -1), 7),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 7)
    ]))

    story.append(summary_table)
    story.append(Spacer(1, 5))

    story.append(Paragraph(
        f"Score calculation: {safe_text(score_basis)}.",
        styles["SmallBody"]
    ))

    # Resume skills
    story.append(Paragraph(
        "3. Resume Skill Analysis",
        styles["SectionHeading"]
    ))

    story.append(Paragraph(
        f"Total extracted skills: {len(candidate_skills)}",
        styles["SmallBody"]
    ))

    if candidate_skills:
        skill_rows = [["Skill", "Category", "Evidence"]]

        for item in candidate_skills:
            if isinstance(item, dict):
                skill_rows.append([
                    Paragraph(safe_text(item.get("skill")), styles["TableText"]),
                    Paragraph(safe_text(item.get("category")), styles["TableText"]),
                    Paragraph(safe_text(item.get("evidence")), styles["TableText"])
                ])
            else:
                skill_rows.append([
                    Paragraph(safe_text(item), styles["TableText"]),
                    Paragraph("Not provided", styles["TableText"]),
                    Paragraph("Not provided", styles["TableText"])
                ])

        skill_table = Table(
            skill_rows,
            colWidths=[40 * mm, 40 * mm, 90 * mm],
            repeatRows=1
        )

        skill_table.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#17365D")),
            ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
            ("GRID", (0, 0), (-1, -1), 0.4, colors.lightgrey),
            ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ("FONTSIZE", (0, 0), (-1, -1), 8),
            ("LEFTPADDING", (0, 0), (-1, -1), 5),
            ("RIGHTPADDING", (0, 0), (-1, -1), 5),
            ("TOPPADDING", (0, 0), (-1, -1), 5),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 5)
        ]))

        story.append(skill_table)
    else:
        story.append(Paragraph(
            "No extracted skills were provided.",
            styles["SmallBody"]
        ))

    # Matching analysis
    story.append(Paragraph(
        "4. Job Requirement Matching",
        styles["SectionHeading"]
    ))

    for heading, items in [
        ("Matched Skills", matched),
        ("Partially Matched Skills", partially_matched),
        ("Missing Required Skills", missing),
        (
            "Matched Preferred Skills",
            matching_result.get("matched_preferred_skills", [])
        ),
        (
            "Partially Matched Preferred Skills",
            matching_result.get("partially_matched_preferred_skills", [])
        ),
        (
            "Missing Preferred Skills",
            matching_result.get("missing_preferred_skills", [])
        )
    ]:
        story.append(Paragraph(heading, styles["Heading3"]))
        story.extend(make_bullet_list(items, styles["SmallBody"]))

    # Assessment evaluation
    story.append(Paragraph(
        "5. Assessment Performance",
        styles["SectionHeading"]
    ))

    question_rows = [["Question", "Skill", "Score", "Feedback"]]

    for item in evaluation_result.get("evaluations", []):
        question_rows.append([
            Paragraph(safe_text(item.get("question_id")), styles["TableText"]),
            Paragraph(safe_text(item.get("skill", "Not provided")), styles["TableText"]),
            Paragraph(
                f"{item.get('score', 0)}/10",
                styles["TableText"]
            ),
            Paragraph(safe_text(item.get("feedback")), styles["TableText"])
        ])

    if len(question_rows) > 1:
        question_table = Table(
            question_rows,
            colWidths=[20 * mm, 38 * mm, 18 * mm, 94 * mm],
            repeatRows=1
        )

        question_table.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#17365D")),
            ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
            ("GRID", (0, 0), (-1, -1), 0.4, colors.lightgrey),
            ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ("LEFTPADDING", (0, 0), (-1, -1), 5),
            ("RIGHTPADDING", (0, 0), (-1, -1), 5),
            ("TOPPADDING", (0, 0), (-1, -1), 5),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 5)
        ]))

        story.append(question_table)
    else:
        story.append(Paragraph(
            "No individual question evaluations were provided.",
            styles["SmallBody"]
        ))

    # Skill-wise performance
    story.append(Paragraph(
        "6. Skill-wise Performance",
        styles["SectionHeading"]
    ))

    performance_rows = [
        ["Skill", "Score", "Maximum", "Percentage"]
    ]

    for item in evaluation_result.get("skill_wise_performance", []):
        performance_rows.append([
            Paragraph(safe_text(item.get("skill")), styles["TableText"]),
            str(item.get("total_score", 0)),
            str(item.get("maximum_score", 0)),
            f"{item.get('percentage', 0)}%"
        ])

    if len(performance_rows) > 1:
        performance_table = Table(
            performance_rows,
            colWidths=[80 * mm, 25 * mm, 30 * mm, 35 * mm],
            repeatRows=1
        )

        performance_table.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#17365D")),
            ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
            ("GRID", (0, 0), (-1, -1), 0.4, colors.lightgrey),
            ("FONTSIZE", (0, 0), (-1, -1), 8),
            ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
            ("LEFTPADDING", (0, 0), (-1, -1), 5),
            ("TOPPADDING", (0, 0), (-1, -1), 5),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 5)
        ]))

        story.append(performance_table)
    else:
        story.append(Paragraph(
            "No skill-wise performance data was provided.",
            styles["SmallBody"]
        ))

    # Strengths and improvements
    story.append(Paragraph(
        "7. Strengths and Areas for Improvement",
        styles["SectionHeading"]
    ))

    all_strengths = []
    all_improvements = []

    for item in evaluation_result.get("evaluations", []):
        all_strengths.extend(item.get("strengths", []))
        all_improvements.extend(item.get("improvements", []))

    story.append(Paragraph("Strengths", styles["Heading3"]))
    story.extend(make_bullet_list(
        list(dict.fromkeys(all_strengths)),
        styles["SmallBody"]
    ))

    story.append(Paragraph(
        "Areas for Improvement",
        styles["Heading3"]
    ))
    story.extend(make_bullet_list(
        list(dict.fromkeys(all_improvements)),
        styles["SmallBody"]
    ))

    # Final recommendation
    story.append(Paragraph(
        "8. Final Evaluation",
        styles["SectionHeading"]
    ))

    story.append(Paragraph(
        f"Overall recommendation: <b>{safe_text(recommendation)}</b>",
        styles["BodyText"]
    ))

    story.append(Spacer(1, 5))

    story.append(Paragraph(
        safe_text(
            evaluation_result.get(
                "overall_feedback",
                "No overall feedback was provided."
            )
        ),
        styles["SmallBody"]
    ))

    story.append(Spacer(1, 15))

    story.append(HRFlowable(
        width="100%",
        thickness=0.5,
        color=colors.lightgrey
    ))

    story.append(Paragraph(
        "Generated by VeriSkill — AI-Powered Competency Verification Platform. "
        "This report supports recruitment decisions and should be reviewed "
        "alongside human judgment.",
        styles["SmallBody"]
    ))

    document.build(story)

    buffer.seek(0)
    return buffer
