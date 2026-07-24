"""
Learning Resources endpoints — free APIs, no auth required except YouTube.

  GET /api/resources/search?q=...          — DuckDuckGo web search (free)
  GET /api/resources/wikipedia?q=...       — Wikipedia summary (free)
  GET /api/resources/youtube?q=...         — YouTube educational videos (requires YOUTUBE_API_KEY)
  GET /api/resources/all?q=...             — All sources aggregated
"""
from __future__ import annotations
import logging
import httpx
from fastapi import APIRouter, Query, HTTPException
from config import get_settings

router   = APIRouter(prefix="/api/resources", tags=["resources"])
logger   = logging.getLogger(__name__)
settings = get_settings()


# ── DuckDuckGo (free, no key needed) ─────────────────────────────────────────

async def _ddg_search(query: str, max_results: int = 5) -> list[dict]:
    """DuckDuckGo Instant Answer API — completely free, no key."""
    try:
        url    = "https://api.duckduckgo.com/"
        params = {"q": query, "format": "json", "no_html": "1", "skip_disambig": "1"}
        async with httpx.AsyncClient(timeout=8.0) as client:
            r = await client.get(url, params=params)
            data = r.json()

        results = []
        # Abstract (main result)
        if data.get("AbstractText"):
            results.append({
                "title":   data.get("Heading", query),
                "snippet": data["AbstractText"][:300],
                "url":     data.get("AbstractURL", ""),
                "source":  "DuckDuckGo",
            })
        # Related topics
        for topic in data.get("RelatedTopics", [])[:max_results]:
            if isinstance(topic, dict) and topic.get("Text"):
                results.append({
                    "title":   topic.get("Text", "")[:60],
                    "snippet": topic.get("Text", "")[:200],
                    "url":     topic.get("FirstURL", ""),
                    "source":  "DuckDuckGo",
                })
        return results[:max_results]
    except Exception as e:
        logger.warning(f"DuckDuckGo search failed: {e}")
        return []


# ── Wikipedia (free REST API) ─────────────────────────────────────────────────

async def _wikipedia_search(query: str) -> dict | None:
    """Wikipedia REST API — free, no key required."""
    try:
        # Search for the page
        search_url = "https://en.wikipedia.org/w/api.php"
        params     = {
            "action": "query", "list": "search",
            "srsearch": query, "format": "json",
            "srlimit": "3",
        }
        async with httpx.AsyncClient(timeout=8.0) as client:
            r       = await client.get(search_url, params=params)
            results = r.json().get("query", {}).get("search", [])

        if not results:
            return None

        title = results[0]["title"]

        # Get page summary
        summary_url = f"https://en.wikipedia.org/api/rest_v1/page/summary/{title.replace(' ', '_')}"
        async with httpx.AsyncClient(timeout=8.0) as client:
            r    = await client.get(summary_url)
            data = r.json()

        return {
            "title":   data.get("title", title),
            "summary": data.get("extract", "")[:600],
            "url":     data.get("content_urls", {}).get("desktop", {}).get("page", f"https://en.wikipedia.org/wiki/{title.replace(' ', '_')}"),
            "image":   data.get("thumbnail", {}).get("source", ""),
        }
    except Exception as e:
        logger.warning(f"Wikipedia search failed: {e}")
        return None


# ── YouTube (requires YOUTUBE_API_KEY — Google Cloud) ────────────────────────

async def _youtube_search(query: str, max_results: int = 4) -> list[dict]:
    """YouTube Data API v3 — requires free Google Cloud API key."""
    if not settings.YOUTUBE_API_KEY:
        return []
    try:
        url    = "https://www.googleapis.com/youtube/v3/search"
        params = {
            "part": "snippet", "q": f"{query} tutorial educational",
            "type": "video", "maxResults": max_results,
            "videoCategoryId": "27",   # Education category
            "key": settings.YOUTUBE_API_KEY,
            "safeSearch": "strict",
        }
        async with httpx.AsyncClient(timeout=8.0) as client:
            r    = await client.get(url, params=params)
            data = r.json()

        videos = []
        for item in data.get("items", []):
            vid_id = item["id"].get("videoId", "")
            snip   = item.get("snippet", {})
            if vid_id:
                videos.append({
                    "video_id":    vid_id,
                    "title":       snip.get("title", ""),
                    "description": snip.get("description", "")[:150],
                    "thumbnail":   snip.get("thumbnails", {}).get("medium", {}).get("url", ""),
                    "channel":     snip.get("channelTitle", ""),
                    "url":         f"https://www.youtube.com/watch?v={vid_id}",
                })
        return videos
    except Exception as e:
        logger.warning(f"YouTube search failed: {e}")
        return []


# ── Routes ────────────────────────────────────────────────────────────────────

@router.get("/search")
async def web_search(q: str = Query(..., min_length=1)):
    results = await _ddg_search(q)
    return {"query": q, "results": results}


@router.get("/wikipedia")
async def wikipedia(q: str = Query(..., min_length=1)):
    result = await _wikipedia_search(q)
    if not result:
        return {"query": q, "result": None}
    return {"query": q, "result": result}


@router.get("/youtube")
async def youtube(q: str = Query(..., min_length=1)):
    if not settings.YOUTUBE_API_KEY:
        return {"query": q, "videos": [], "note": "Set YOUTUBE_API_KEY in .env to enable YouTube results"}
    videos = await _youtube_search(q)
    return {"query": q, "videos": videos}


@router.get("/all")
async def all_resources(q: str = Query(..., min_length=1)):
    """Aggregate all learning resources in one call."""
    import asyncio
    web_task  = asyncio.create_task(_ddg_search(q, max_results=4))
    wiki_task = asyncio.create_task(_wikipedia_search(q))
    yt_task   = asyncio.create_task(_youtube_search(q, max_results=3))

    web, wiki, yt = await asyncio.gather(web_task, wiki_task, yt_task)

    return {
        "query":     q,
        "web":       web,
        "wikipedia": wiki,
        "youtube":   yt,
    }
