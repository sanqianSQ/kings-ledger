#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把《财务会计期末复习题（参考答案标注版）.docx》转成刷题题库。

用法：
    python build_data.py [带答案的docx路径]
输出：
    questions.json   结构化题库（唯一数据源）
    questions.js     同内容，供浏览器直接 <script> 加载
"""
import json
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
DEFAULT_DOCX = Path(r"C:\Users\baish\Documents\deepseek-harness\default-workspace\work\accounting-final\财务会计期末复习题_参考答案标注版.docx")

KIND_BY_HEADING = {"一、单项选择题": "single", "二、多项选择题": "multiple", "三、判断题": "judge"}
EXPECTED = {"single": 20, "multiple": 20, "judge": 20}


def clean_ws(text):
    return re.sub(r"\s+", " ", text).strip()


def clean_stem(text):
    text = clean_ws(text)
    text = re.sub(r"^\d+\s*[.．、]\s*", "", text).strip()
    # 去掉题干末尾的作答括号，例如“（      ）”
    text = re.sub(r"[（(]\s*[)）]\s*$", "", text).strip()
    return text


def parse_docx(path):
    from docx import Document

    paras = [p.text for p in Document(str(path)).paragraphs]
    groups = []
    kind = None
    expected = {"single": 0, "multiple": 0, "judge": 0}
    current = None
    for raw in paras:
        s = raw.strip()
        if not s:
            continue
        if s in KIND_BY_HEADING:
            kind = KIND_BY_HEADING[s]
            current = None
            continue
        if kind is None:
            continue
        m = re.match(r"^(\d+)\s*[.．、]\s*", s)
        if m and int(m.group(1)) == expected[kind] + 1:
            expected[kind] += 1
            current = {"kind": kind, "number": expected[kind], "parts": [s]}
            groups.append(current)
        elif current is not None:
            current["parts"].append(s)
    assert expected == EXPECTED, expected
    assert len(groups) == 60, len(groups)

    questions = []
    for g in groups:
        kind = g["kind"]
        num = g["number"]
        text = "\n".join(g["parts"])
        m = re.search(r"【答案】\s*(\S+)\s*$", text)
        assert m, (kind, num, text[-40:])
        ans_raw = m.group(1).strip()
        content = text[: m.start()].strip()
        lines = [ln.strip() for ln in content.split("\n") if ln.strip()]
        if kind == "judge":
            stem = clean_stem(" ".join(lines))
            assert ans_raw in ("√", "×"), (kind, num, ans_raw)
            opts = [{"key": "T", "text": "正确"}, {"key": "F", "text": "错误"}]
            answer = ["T"] if ans_raw == "√" else ["F"]
            assert stem, (kind, num)
        else:
            first_opt = None
            for i, ln in enumerate(lines):
                if re.match(r"^A\s*[.．、]", ln):
                    first_opt = i
                    break
            assert first_opt is not None and first_opt >= 1, (kind, num, lines[:4])
            stem = clean_stem(" ".join(lines[:first_opt]))
            opts = []
            for ln in lines[first_opt:]:
                om = re.match(r"^([A-D])\s*[.．、]\s*(.+)$", ln)
                assert om, (kind, num, ln[:40])
                opts.append({"key": om.group(1), "text": clean_ws(om.group(2))})
            assert [o["key"] for o in opts] == ["A", "B", "C", "D"], (kind, num, opts)
            answer = sorted(list(ans_raw))
            assert all(k in "ABCD" for k in answer) and len(set(answer)) == len(answer), (kind, num, ans_raw)
            if kind == "single":
                assert len(answer) == 1, (kind, num, ans_raw)
            else:
                assert len(answer) >= 2, (kind, num, ans_raw)
        questions.append({
            "id": f"{kind}-{num:02d}",
            "kind": kind,
            "number": num,
            "stem": stem,
            "options": opts,
            "answer": answer,
        })
    return questions


def main():
    src = Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_DOCX
    questions = parse_docx(src)
    counts = {
        "all": len(questions),
        "single": sum(1 for q in questions if q["kind"] == "single"),
        "multiple": sum(1 for q in questions if q["kind"] == "multiple"),
        "judge": sum(1 for q in questions if q["kind"] == "judge"),
    }
    payload = {
        "title": "王者总账",
        "subtitle": "财务会计期末复习客观题",
        "source": "财务会计期末复习题（参考答案标注版）",
        "counts": counts,
        "questions": questions,
    }
    out_json = HERE / "questions.json"
    out_json.write_text(json.dumps(payload, ensure_ascii=False, indent=1), encoding="utf-8")
    out_js = HERE / "questions.js"
    out_js.write_text("window.QUIZ_DATA = " + json.dumps(payload, ensure_ascii=False, indent=1) + ";\n", encoding="utf-8")
    print("题型:", counts)
    for kind in ("single", "multiple", "judge"):
        sample = next(q for q in questions if q["kind"] == kind)
        print(f"[sample {kind}] {sample['stem'][:50]} | 选项:", [o["text"][:14] for o in sample["options"]], "| 答案:", sample["answer"])
    print("SAVED:", out_json, out_js)


if __name__ == "__main__":
    main()
