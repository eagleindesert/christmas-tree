#!/usr/bin/env python3
# /// script
# requires-python = ">=3.10"
# dependencies = []
# ///
"""
.env.example 양식에 맞춰 .env 파일을 안전하게 동기화하는 스크립트.

특징:
- 저장소 루트를 기본 대상 경로로 고정 (CWD에 무관하게 일관 동작)
- 기존 .env 값(빈 값, 따옴표, 멀티라인, 인라인 주석 포함)을 보존하면서 양식 전체 반영
- .env.example에 없는 기존 키는 주석과 함께 마지막 '추가 설정' 구역에 보존
- 멱등성 보장 (변경 사항 없을 시 불필요한 재작성 방지)
- 형식 오류·중복 키 발생 시 어떤 값도 노출하지 않고 즉시 종료하며 원본 유지
- 원자적(Atomic) 파일 교체 및 0600 권한 강제 적용
"""

from __future__ import annotations

import argparse
import os
import re
import secrets
import stat
import sys
from dataclasses import dataclass, field
from pathlib import Path

KEY_PATTERN = re.compile(r"^(export[ \t]+)?([A-Za-z_][A-Za-z0-9_]*)[ \t]*=(.*)$")

EXTRA_SECTION_DIVIDER = (
    "# ============================================================================="
)
EXTRA_SECTION_TITLE = "# 추가 설정"
EXTRA_SECTION_DESC = "# .env.example 양식에 없는 기존 .env 설정입니다."
EXTRA_HEADER_LINES = (
    EXTRA_SECTION_DIVIDER,
    EXTRA_SECTION_TITLE,
    EXTRA_SECTION_DIVIDER,
    EXTRA_SECTION_DESC,
)


class EnvParseError(Exception):
    """환경변수 파일 구문·중복 오류 (값은 절대 메시지에 포함하지 않음)."""


@dataclass
class EnvEntry:
    key: str
    export_prefix: str
    raw_rhs: str
    preceding_comments: list[str] = field(default_factory=list)
    line_no: int = 0

    def render(self) -> str:
        return f"{self.export_prefix}{self.key}={self.raw_rhs}"


@dataclass
class TemplateItem:
    kind: str  # "raw" | "entry"
    raw_line: str = ""
    entry: EnvEntry | None = None


def _consume_quoted_rhs(
    first_rest: str,
    lines: list[str],
    start_idx: int,
    file_label: str,
    start_line_no: int,
) -> tuple[str, int]:
    """
    따옴표로 시작하는 값(단일 줄 또는 멀티라인)을 검증·수집한다.
    반환값: (raw_rhs, 다음 처리할 인덱스)
    """
    quote = first_rest[0]
    collected: list[str] = []
    idx = start_idx
    segment = first_rest[1:]
    escaped = False

    while True:
        pos = 0
        closed_at: int | None = None
        while pos < len(segment):
            ch = segment[pos]
            if quote == '"' and escaped:
                escaped = False
                pos += 1
                continue
            if quote == '"' and ch == "\\":
                escaped = True
                pos += 1
                continue
            if ch == quote:
                closed_at = pos
                break
            pos += 1

        if closed_at is not None:
            trailing = segment[closed_at + 1 :]
            trailing_stripped = trailing.lstrip(" \t")
            if trailing_stripped and not trailing_stripped.startswith("#"):
                raise EnvParseError(
                    f"{file_label}:{idx + 1}: 닫는 따옴표 뒤에 허용되지 않는 구문이 있습니다."
                )
            collected.append(segment if idx != start_idx else first_rest)
            return "\n".join(collected), idx + 1

        collected.append(segment if idx != start_idx else first_rest)
        idx += 1
        if idx >= len(lines):
            raise EnvParseError(
                f"{file_label}:{start_line_no}: 따옴표가 닫히지 않은 값이 있습니다."
            )
        segment = lines[idx]
        escaped = False


def _parse_entry_at(
    lines: list[str], idx: int, file_label: str
) -> tuple[EnvEntry, int]:
    line_no = idx + 1
    line = lines[idx]
    match = KEY_PATTERN.match(line)
    if not match:
        raise EnvParseError(
            f"{file_label}:{line_no}: 올바른 KEY=VALUE 형식이 아닙니다."
        )

    export_prefix = match.group(1) or ""
    key = match.group(2)
    rhs_first = match.group(3)

    stripped_leading = rhs_first.lstrip(" \t")
    if stripped_leading.startswith(('"', "'")):
        leading_ws_len = len(rhs_first) - len(stripped_leading)
        leading_ws = rhs_first[:leading_ws_len]
        quoted_body, next_idx = _consume_quoted_rhs(
            stripped_leading, lines, idx, file_label, line_no
        )
        raw_rhs = leading_ws + quoted_body
    else:
        raw_rhs = rhs_first
        next_idx = idx + 1

    return (
        EnvEntry(
            key=key,
            export_prefix=export_prefix,
            raw_rhs=raw_rhs,
            line_no=line_no,
        ),
        next_idx,
    )


def parse_template(text: str, file_label: str) -> tuple[list[TemplateItem], set[str]]:
    """`.env.example`을 파싱하여 구조(주석·빈 줄·항목)와 키 집합을 반환한다."""
    normalized = text.replace("\r\n", "\n").replace("\r", "\n")
    lines = normalized.split("\n")
    # 마지막 개행으로 인한 빈 tail 요소 제거
    if lines and lines[-1] == "":
        lines.pop()

    items: list[TemplateItem] = []
    seen_keys: set[str] = set()
    idx = 0

    while idx < len(lines):
        line = lines[idx]
        stripped = line.strip()
        if not stripped or stripped.startswith("#"):
            items.append(TemplateItem(kind="raw", raw_line=line))
            idx += 1
            continue

        entry, next_idx = _parse_entry_at(lines, idx, file_label)
        if entry.key in seen_keys:
            raise EnvParseError(
                f"{file_label}:{entry.line_no}: 중복된 키가 있습니다 ({entry.key})."
            )
        seen_keys.add(entry.key)
        items.append(TemplateItem(kind="entry", entry=entry))
        idx = next_idx

    return items, seen_keys


def _strip_extra_banner(comments: list[str]) -> list[str]:
    """기존에 자동 생성된 '추가 설정' 배너 주석을 제거하여 멱등성을 보장한다."""
    cleaned: list[str] = []
    i = 0
    n = len(comments)
    while i < n:
        if (
            i + 3 < n
            and comments[i].strip() == EXTRA_SECTION_DIVIDER
            and comments[i + 1].strip() == EXTRA_SECTION_TITLE
            and comments[i + 2].strip() == EXTRA_SECTION_DIVIDER
            and comments[i + 3].strip() == EXTRA_SECTION_DESC
        ):
            i += 4
            continue
        if (
            i + 2 < n
            and comments[i].strip() == EXTRA_SECTION_DIVIDER
            and comments[i + 1].strip() == EXTRA_SECTION_TITLE
            and comments[i + 2].strip() == EXTRA_SECTION_DIVIDER
        ):
            i += 3
            continue
        cleaned.append(comments[i])
        i += 1
    return cleaned


def parse_existing_env(text: str, file_label: str) -> tuple[dict[str, EnvEntry], list[str]]:
    """기존 `.env`를 파싱하여 키별 엔트리(연관 주석 포함)와 등장 순서를 반환한다."""
    normalized = text.replace("\r\n", "\n").replace("\r", "\n")
    lines = normalized.split("\n")
    if lines and lines[-1] == "":
        lines.pop()

    entries: dict[str, EnvEntry] = {}
    order: list[str] = []
    pending_comments: list[str] = []
    idx = 0

    while idx < len(lines):
        line = lines[idx]
        stripped = line.strip()
        if not stripped:
            pending_comments.clear()
            idx += 1
            continue
        if stripped.startswith("#"):
            pending_comments.append(line)
            idx += 1
            continue

        entry, next_idx = _parse_entry_at(lines, idx, file_label)
        if entry.key in entries:
            raise EnvParseError(
                f"{file_label}:{entry.line_no}: 중복된 키가 있습니다 ({entry.key})."
            )
        entry.preceding_comments = _strip_extra_banner(pending_comments)
        pending_comments = []
        entries[entry.key] = entry
        order.append(entry.key)
        idx = next_idx

    return entries, order


def render_synced_env(
    template_items: list[TemplateItem],
    template_keys: set[str],
    existing_entries: dict[str, EnvEntry],
    existing_order: list[str],
) -> tuple[str, int, int, int]:
    """템플릿 구조와 기존 값을 결합해 최종 `.env` 본문과 통계를 생성한다."""
    out_lines: list[str] = []
    preserved_count = 0
    added_count = 0

    for item in template_items:
        if item.kind == "raw":
            out_lines.append(item.raw_line)
        else:
            assert item.entry is not None
            key = item.entry.key
            if key in existing_entries:
                out_lines.append(existing_entries[key].render())
                preserved_count += 1
            else:
                out_lines.append(item.entry.render())
                added_count += 1

    extra_keys = [k for k in existing_order if k not in template_keys]
    if extra_keys:
        while out_lines and out_lines[-1] == "":
            out_lines.pop()
        if out_lines:
            out_lines.append("")
        out_lines.extend(EXTRA_HEADER_LINES)
        for idx, key in enumerate(extra_keys):
            entry = existing_entries[key]
            if idx > 0 and entry.preceding_comments:
                out_lines.append("")
            out_lines.extend(entry.preceding_comments)
            out_lines.append(entry.render())

    rendered = "\n".join(out_lines) + "\n"
    return rendered, preserved_count, added_count, len(extra_keys)


def atomic_write_secret_file(target_path: Path, content: str) -> None:
    """0600 권한으로 임시 파일을 생성한 뒤 fsync 및 원자적 교체(os.replace)를 수행한다."""
    parent = target_path.parent
    parent.mkdir(parents=True, exist_ok=True)

    tmp_path: Path | None = None
    for _ in range(16):
        candidate = parent / f".{target_path.name}.tmp.{os.getpid()}.{secrets.token_hex(6)}"
        try:
            fd = os.open(
                candidate,
                os.O_WRONLY | os.O_CREAT | os.O_EXCL,
                0o600,
            )
            tmp_path = candidate
            break
        except FileExistsError:
            continue
    else:
        raise OSError("임시 파일 생성에 실패했습니다.")

    try:
        try:
            os.fchmod(fd, 0o600)
        except AttributeError:
            os.chmod(tmp_path, 0o600)

        with os.fdopen(fd, "w", encoding="utf-8", newline="\n") as fh:
            fh.write(content)
            fh.flush()
            os.fsync(fh.fileno())

        os.chmod(tmp_path, 0o600)
        os.replace(tmp_path, target_path)
    except Exception:
        if tmp_path is not None:
            try:
                tmp_path.unlink(missing_ok=True)
            except OSError:
                pass
        raise


def sync_env_files(example_path: Path, target_path: Path) -> str:
    """example_path를 기준으로 target_path를 동기화하고 상태 요약 문자열을 반환한다."""
    if not example_path.is_file():
        raise FileNotFoundError(f"템플릿 파일이 없습니다: {example_path.name}")

    example_text = example_path.read_text(encoding="utf-8")
    template_items, template_keys = parse_template(example_text, example_path.name)

    existed = target_path.exists()
    existing_raw_text: str | None = None
    existing_entries: dict[str, EnvEntry] = {}
    existing_order: list[str] = []

    if existed:
        if not target_path.is_file():
            raise EnvParseError(f"{target_path.name}: 일반 파일이 아닙니다.")
        existing_raw_text = target_path.read_text(encoding="utf-8")
        existing_entries, existing_order = parse_existing_env(
            existing_raw_text, target_path.name
        )

    rendered, preserved_count, added_count, extra_count = render_synced_env(
        template_items, template_keys, existing_entries, existing_order
    )

    if existed and existing_raw_text == rendered:
        current_mode = stat.S_IMODE(target_path.stat().st_mode)
        if current_mode != 0o600:
            os.chmod(target_path, 0o600)
            return f"{target_path.name}: 내용 변경 없음 (권한을 0600으로 보정)"
        return f"{target_path.name}: 변경 사항 없음 (최신 상태)"

    atomic_write_secret_file(target_path, rendered)

    if not existed:
        return f"{target_path.name}: 새로 생성 완료 (기본 키 {added_count}개, 권한 0600)"

    return (
        f"{target_path.name}: 동기화 완료 "
        f"(보존 {preserved_count}개, 신규 추가 {added_count}개, 추가 설정 {extra_count}개, 권한 0600)"
    )


def get_repo_root() -> Path:
    """CWD와 무관하게 저장소 루트 디렉토리를 반환한다."""
    return Path(__file__).resolve().parent.parent


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description=".env.example 양식에 맞춰 .env를 안전하게 동기화합니다."
    )
    parser.add_argument(
        "--root",
        type=Path,
        default=None,
        help="동기화 대상 루트 디렉토리 (기본값: 저장소 루트 고정)",
    )
    args = parser.parse_args(argv)

    root_dir = args.root.resolve() if args.root is not None else get_repo_root()
    example_path = root_dir / ".env.example"
    target_path = root_dir / ".env"

    try:
        summary = sync_env_files(example_path, target_path)
    except (EnvParseError, FileNotFoundError, OSError) as exc:
        print(f"[오류] {exc}", file=sys.stderr)
        return 1

    print(f"[sync_env] {summary}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
