"""CHZZK and GitHub API helpers."""
from __future__ import annotations

from io import BytesIO
from PIL import Image, ImageOps

import json #json -> dict 변환
import re
import urllib.error
from urllib.parse import urlencode
import urllib.request #치지직, github api에 http 요청

from .config import (
    APP_NAME, #GitHub API 요청에 넣는 애플리케이션 이름
    APP_VERSION, #현재 앱 버전
    CHANNEL_API_URL, #치지직 채널 정보 api
    CHANNEL_ID_PATTERN, #채널 id 형식검사 정규식
    LIVE_API_URL, #치지직 라이브 상태 api
    UPDATE_API_URL, #github 최신 릴리즈 api
    URL_ID_PATTERN, #URL에서 채널 id 추출을 위한 정규식
)


def extract_channel_id(value: str) -> str | None:
    value = value.strip() #앞뒤 공백제거
    if CHANNEL_ID_PATTERN.fullmatch(value): #입력값이 채널id 형식인지 검사
        return value.lower()
    match = URL_ID_PATTERN.search(value)
    return match.group(1).lower() if match else None


class ApiResponseError(urllib.error.URLError):
    """The remote response does not establish a valid channel state."""


def request_content(url: str) -> dict:
    request = urllib.request.Request(
        url,
        headers={"User-Agent": f"Mozilla/5.0 AutoChzzk/{APP_VERSION}", "Accept": "application/json"},
    ) #기본 get요청
    with urllib.request.urlopen(request, timeout=15) as response:
        try:
            payload = json.load(response)  # 받아온 JSON을 dict로 변환
        except (ValueError, UnicodeError) as exc:
            raise ApiResponseError("API 응답을 해석하지 못했습니다.") from exc
    if not isinstance(payload, dict) or payload.get("code") != 200:
        raise ApiResponseError("API 성공 응답이 아닙니다.")
    content = payload.get("content")
    if not isinstance(content, dict):
        raise ApiResponseError("API content 형식이 올바르지 않습니다.")
    return content


def search_channels(keyword: str) -> list[tuple[str, str, int, str | None]]:
    channel_id = extract_channel_id(keyword)
    if channel_id:
        channel = request_content(CHANNEL_API_URL.format(channel_id=channel_id))
        name = channel.get("channelName")
        if not isinstance(name, str) or not name.strip():
            raise ApiResponseError("채널 이름이 없는 응답입니다.")
        return [(channel_id, name, int(channel["followerCount"]), channel.get("channelImageUrl"))]
    matches = {}
    offset = 0
    while True:
        query = urlencode({"keyword": keyword, "offset": offset, "size": 50})
        content = request_content(f"https://api.chzzk.naver.com/service/v1/search/channels?{query}")
        rows = content.get("data")
        if not isinstance(rows, list):
            raise ApiResponseError("채널 검색 결과를 읽지 못했습니다.")
        for row in rows:
            channel = row["channel"]
            name = channel["channelName"]
            channel_id = channel["channelId"]
            if CHANNEL_ID_PATTERN.fullmatch(channel_id) and keyword.casefold() in name.casefold():
                matches[channel_id] = (channel_id, name, int(channel["followerCount"]), channel.get("channelImageUrl"))
        next_page = (content.get("page") or {}).get("next") or {}
        next_offset = next_page.get("offset")
        if not rows or next_offset is None or int(next_offset) <= offset:
            break
        offset = int(next_offset)
    return sorted(matches.values(), key=lambda item: (-item[2], item[1], item[0]))


def get_channel_name(channel_id: str) -> str:
    name = request_content(CHANNEL_API_URL.format(channel_id=channel_id)).get("channelName")
    if not isinstance(name, str) or not name.strip():
        raise ApiResponseError("채널 이름이 없는 응답입니다.")
    return name


def get_channel_photo(channel_id: str) -> Image.Image | None:
    url = request_content(CHANNEL_API_URL.format(channel_id=channel_id)).get("channelImageUrl")
    return download_channel_photo(url)


def download_channel_photo(url: str | None) -> Image.Image | None:
    if not isinstance(url, str) or not url.startswith("https://"):
        return None
    limit = 4 * 1024 * 1024
    with urllib.request.urlopen(url, timeout=8) as response:
        data = response.read(limit + 1)
    if len(data) > limit:
        return None
    with Image.open(BytesIO(data)) as source:
        if source.width * source.height > 16_000_000:
            return None
        return ImageOps.fit(source.convert("RGBA"), (26, 26), method=Image.Resampling.LANCZOS)


def get_live_status(channel_id: str) -> tuple[bool, str]:
    content = request_content(LIVE_API_URL.format(channel_id=channel_id))
    status = content.get("status")
    if status not in ("OPEN", "CLOSE"):
        raise ApiResponseError("방송 상태가 확인되지 않은 응답입니다.")
    title = content.get("liveTitle")
    if title is not None and not isinstance(title, str):
        raise ApiResponseError("방송 제목 형식이 올바르지 않습니다.")
    return status == "OPEN", title or "제목 없는 방송"


def version_key(version: str) -> tuple[int, ...]:
    """Convert a release tag such as v1.2.0 into a comparable version tuple."""
    numbers = re.findall(r"\d+", version)
    return tuple(int(number) for number in numbers) if numbers else ()


def get_latest_release() -> dict: #dict를 반환한다
    request = urllib.request.Request(
        UPDATE_API_URL,
        headers={"User-Agent": f"{APP_NAME}/{APP_VERSION}", "Accept": "application/vnd.github+json"},
    ) #어떤 주소로 요청할지 설계도 작성. UPDATE_API_URL로 요청, headers: 서버로전달하는 부가정보
    with urllib.request.urlopen(request, timeout=8) as response: #실제 요청을 request에 따라 보내고, 응답을 response에 저장. timeout: 8초동안 응답없으면 에러발생
        try:
            release = json.load(response)
        except (ValueError, UnicodeError) as exc:
            raise ApiResponseError("업데이트 응답을 해석하지 못했습니다.") from exc
    if not isinstance(release, dict):
        raise ApiResponseError("업데이트 응답 형식이 올바르지 않습니다.")
    return release
