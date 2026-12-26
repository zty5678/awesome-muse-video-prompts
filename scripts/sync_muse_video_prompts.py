#!/usr/bin/env python3
"""Sync every Muse Video prompt from muse-ai-code into this repository.

Reads src/lib/musePrompts.ts from the local muse-ai-code checkout (via bun, so the
TypeScript data is evaluated exactly as the site uses it), keeps every record with
kind == "video" and a non-null prompt, and regenerates cases.json, README.md and
README_zh.md. Prompt text is copied verbatim; nothing is translated or rewritten.

Usage:
  python3 scripts/sync_muse_video_prompts.py [--source PATH] [--check]

  --check  only report what would change, do not write files.
"""
import argparse
import html
import json
import os
import re
import subprocess
import sys
import tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEFAULT_SOURCE = os.path.join(os.path.dirname(ROOT), "muse-ai-code")
SITE = "https://zty5678.github.io/awesome-muse-video-prompts/"
MUSE_SITE = "https://museaicode.cc/muse-ai-prompts/"
GENERATOR = "https://imgstyler.com/muse-ai-video-generator"
ISSUES = "https://github.com/zty5678/awesome-muse-video-prompts/issues/new"

# Category labels copied from muse-ai-code src/lib/musePromptsCopy.ts (en / zh-CN).
TOPICS = {
    "people": ("People & dialogue", "人物与对白"),
    "creative": ("Creative & surreal", "创意与超现实"),
    "camera": ("Camera work", "镜头运动"),
    "mood": ("Light & atmosphere", "光影与氛围"),
    "art": ("Art & illustration", "艺术与插画"),
    "product": ("Products & flat lays", "产品与平铺图"),
    "3d": ("3D & diagrams", "3D 与图解"),
    "preview": ("Official preview", "官方预览"),
    "poster": ("Posters & text", "海报与文字"),
    "photo": ("Photos & scenes", "照片与场景"),
    "interior": ("Rooms & interiors", "房间与室内"),
    "edit": ("Photo editing", "照片编辑"),
}
TOPIC_ORDER = ["people", "creative", "camera", "mood", "art", "product", "3d", "preview",
               "poster", "photo", "interior", "edit"]

DUMP_TS = """
const mod = await import(process.argv[2] + "/src/lib/musePrompts.ts");
const out = mod.PROMPTS.map((p) => ({ ...p, slug: mod.promptSlug(p) }));
console.log(JSON.stringify(out));
"""


def load_source(source):
    with tempfile.NamedTemporaryFile("w", suffix=".ts", delete=False) as fh:
        fh.write(DUMP_TS)
        tmp = fh.name
    try:
        res = subprocess.run(["bun", tmp, source], capture_output=True, text=True, check=True)
    finally:
        os.unlink(tmp)
    return json.loads(res.stdout)


def poster_of(item):
    media = item.get("media") or []
    if not media:
        return ""
    m = media[0]
    url = m.get("poster") or m["src"]
    if "pbs.twimg.com" in url and "?" not in url:
        url += "?name=small"
    return url


def build_cases(prompts):
    videos = [p for p in prompts if p.get("kind") == "video"]
    skipped = [p["no"] for p in videos if not p.get("prompt")]
    kept = [p for p in videos if p.get("prompt")]
    seen_no, seen_prompt, cases = set(), set(), []
    for p in sorted(kept, key=lambda p: p["no"], reverse=True):
        if p["no"] in seen_no or p["prompt"] in seen_prompt:
            continue
        seen_no.add(p["no"])
        seen_prompt.add(p["prompt"])
        topic = p["topic"]
        en, zh = TOPICS.get(topic, (topic, topic))
        case = {
            "id": p["no"],
            "category": en,
            "category_zh": zh,
            "topic": topic,
            "title": p["title"]["en"],
            "title_zh": p["title"].get("zh-CN") or p["title"]["en"],
            "creator": (p.get("author") or {}).get("handle", ""),
            "source": p["source"],
            "poster": poster_of(p),
            "prompt": p["prompt"],
            "date": p["date"],
            "muse_page": MUSE_SITE + p["slug"],
        }
        if p.get("promptLang"):
            case["prompt_lang"] = p["promptLang"]
        media = p.get("media") or []
        if media and media[0]["src"].endswith(".mp4"):
            case["video"] = media[0]["src"]
        if p.get("beta"):
            case["beta"] = True
        if p.get("needsPhoto"):
            case["needs_photo"] = True
        cases.append(case)
    return cases, len(videos), skipped


def md_escape(text):
    return html.escape(text, quote=True).replace("|", "&#124;").replace("[", "&#91;").replace("]", "&#93;")


def excerpt(prompt, limit=140):
    text = re.sub(r"\s+", " ", prompt).strip()
    if len(text) > limit:
        text = text[:limit].rstrip() + "…"
    return md_escape(text)


def anchor(label):
    # GitHub heading anchor.
    a = label.strip().lower()
    a = re.sub(r"[^\w\- ]", "", a)
    return a.replace(" ", "-")


def build_readme(cases, lang):
    zh = lang == "zh"
    n = len(cases)
    groups = []
    for topic in TOPIC_ORDER + sorted({c["topic"] for c in cases} - set(TOPIC_ORDER)):
        items = [c for c in cases if c["topic"] == topic]
        if items:
            groups.append((topic, items))
    latest = max(c["date"] for c in cases)
    out = []
    if zh:
        out += [
            "# Awesome Muse Video Prompts",
            "",
            f"[English](README.md) · 简体中文 · **[打开视频画廊]({SITE})**",
            "",
            f"收录 {n} 条 Muse Video 提示词，与 [Muse AI Code 的视频提示词页](https://museaicode.cc/zh-CN/muse-ai-prompts?type=video) 一致。"
            "提示词正文按原帖发布的语言逐字保留，未翻译、未改写。点击封面或标题进入详情页，可查看原帖并复制完整提示词。",
            "",
            f"**想自己制作 Muse Video？** 可以使用 [ImgStyler Muse AI 视频生成器]({GENERATOR})，最长支持 **30 秒**。",
            "",
            " · ".join(f"[{TOPICS.get(t, (t, t))[1]}（{len(items)}）](#{anchor(TOPICS.get(t, (t, t))[1])})" for t, items in groups),
            "",
            f"数据文件：[cases.json](cases.json) · 最新原帖日期：{latest} · 部分 X 原帖可能需要登录。",
            "",
        ]
    else:
        out += [
            "# Awesome Muse Video Prompts",
            "",
            f"English · [简体中文](README_zh.md) · **[Browse the video gallery]({SITE})**",
            "",
            f"{n} Muse Video prompts, matching the [Muse AI Code video prompt list](https://museaicode.cc/muse-ai-prompts?type=video). "
            "Each prompt is reproduced verbatim in the language of its original post. Open any cover for the original post and the full prompt.",
            "",
            f"**Make your own video:** [ImgStyler Muse AI Video Generator]({GENERATOR}) supports videos up to **30 seconds** long.",
            "",
            " · ".join(f"[{TOPICS.get(t, (t, t))[0]} ({len(items)})](#{anchor(TOPICS.get(t, (t, t))[0])})" for t, items in groups),
            "",
            f"Data file: [cases.json](cases.json) · Newest original post: {latest} · X may require sign-in.",
            "",
        ]
    for topic, items in groups:
        label = TOPICS.get(topic, (topic, topic))[1 if zh else 0]
        out += [f"## {label}", ""]
        out += ["| 视频详情 | 原帖 | 提示词开头 |" if zh else "| Video details | Original post | Prompt excerpt |",
                "| --- | --- | --- |"]
        for c in items:
            title = c["title_zh"] if zh else c["title"]
            url = f"{SITE}prompt.html?id={c['id']}"
            alt = md_escape(title)
            src_label = "原帖" if zh else "Original post"
            if "testingcatalog.com" in c["source"]:
                src_label = "TestingCatalog"
            out.append(
                f'| [<img src="{c["poster"]}" width="200" alt="{alt}">]({url})<br>'
                f'[#{c["id"]} {alt}]({url}) | [{src_label}]({c["source"]}) | {excerpt(c["prompt"])} |'
            )
        out.append("")
    if zh:
        out += [
            "## 署名与更正",
            "",
            "提示词正文逐字摘自各条链接的原帖，视频和提示词的权利归原作者所有。如需更正或移除，请附原帖链接"
            f"[提交 Issue]({ISSUES})。",
            "",
        ]
    else:
        out += [
            "## Credits and corrections",
            "",
            "Prompt text is reproduced verbatim from the linked original posts. The prompts and videos belong to their creators. "
            f"For a correction or removal, [open an issue]({ISSUES}) with the post URL.",
            "",
        ]
    return "\n".join(out)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--source", default=DEFAULT_SOURCE)
    ap.add_argument("--check", action="store_true")
    args = ap.parse_args()
    prompts = load_source(os.path.abspath(args.source))
    cases, video_total, skipped = build_cases(prompts)
    outputs = {
        "cases.json": json.dumps(cases, ensure_ascii=False, indent=2) + "\n",
        "README.md": build_readme(cases, "en"),
        "README_zh.md": build_readme(cases, "zh"),
    }
    old_path = os.path.join(ROOT, "cases.json")
    old = json.load(open(old_path)) if os.path.exists(old_path) else []
    old_ids = {c["id"] for c in old}
    new_ids = {c["id"] for c in cases}
    print(f"source video records: {video_total}; skipped (prompt null): {skipped}")
    print(f"cases before: {len(old)}; after: {len(cases)}; added ids: {len(new_ids - old_ids)}; removed ids: {sorted(old_ids - new_ids)}")
    for name, text in outputs.items():
        path = os.path.join(ROOT, name)
        before = open(path, encoding="utf-8").read() if os.path.exists(path) else None
        changed = before != text
        print(f"{name}: {'changed' if changed else 'unchanged'}")
        if changed and not args.check:
            with open(path, "w", encoding="utf-8") as fh:
                fh.write(text)


if __name__ == "__main__":
    sys.exit(main())
