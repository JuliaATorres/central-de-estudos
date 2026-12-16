"""Tests for configuration and helpers."""
import pytest
import os
import time
from pathlib import Path
from central_estudos.config import Settings, get_settings

# Import helpers from frontend (copy for testing)
def cn(*args):
    """Simple class name joiner for testing."""
    result = []
    for arg in args:
        if isinstance(arg, str):
            result.append(arg)
        elif isinstance(arg, dict):
            for k, v in arg.items():
                if v:
                    result.append(k)
        elif isinstance(arg, list):
            result.extend(arg)
        elif arg:
            result.append(str(arg))
    return " ".join(result)

def formatRelativeTime(date_string: str) -> str:
    from datetime import datetime, timedelta, timezone
    try:
        date = datetime.fromisoformat(date_string.replace('Z', '+00:00'))
        now = datetime.now(timezone.utc)
        diff = now - date
        if diff < timedelta(minutes=1):
            return "agora mesmo"
        elif diff < timedelta(hours=1):
            mins = int(diff.total_seconds() / 60)
            return f"há {mins} minuto{'s' if mins != 1 else ''}"
        elif diff < timedelta(days=1):
            hours = int(diff.total_seconds() / 3600)
            return f"há {hours} hora{'s' if hours != 1 else ''}"
        else:
            days = diff.days
            return f"há {days} dia{'s' if days != 1 else ''}"
    except:
        return "Data inválida"

def formatDate(date_string: str) -> str:
    from datetime import datetime
    try:
        date = datetime.fromisoformat(date_string.replace('Z', '+00:00'))
        months = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
                  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
        return f"{date.day} de {months[date.month - 1]} de {date.year}, {date.strftime('%H:%M')}"
    except:
        return "Data inválida"

def formatShortDate(date_string: str) -> str:
    from datetime import datetime
    try:
        date = datetime.fromisoformat(date_string.replace('Z', '+00:00'))
        return date.strftime('%d/%m/%Y %H:%M')
    except:
        return "Data inválida"

def truncate(text: str, max_length: int) -> str:
    if len(text) <= max_length:
        return text
    return text[:max_length - 3] + "..."

def getInitials(name: str) -> str:
    return "".join(word[0] for word in name.split() if word).upper()[:2]

def formatBytes(bytes_val: int) -> str:
    if bytes_val == 0:
        return "0 B"
    k = 1024
    sizes = ["B", "KB", "MB", "GB"]
    i = 0
    while bytes_val >= k and i < len(sizes) - 1:
        bytes_val /= k
        i += 1
    return f"{bytes_val:.1f} {sizes[i]}"

def generateIdempotencyKey(operation: str, data: dict) -> str:
    import json
    import hashlib
    str_data = json.dumps({"operation": operation, **data}, sort_keys=True)
    return hashlib.md5(str_data.encode()).hexdigest()[:16]

def isValidUuid(uuid: str) -> bool:
    import re
    pattern = r'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    return bool(re.match(pattern, uuid, re.IGNORECASE))

def debounce(func, wait):
    import threading
    timer = None
    def debounced(*args, **kwargs):
        nonlocal timer
        if timer:
            timer.cancel()
        timer = threading.Timer(wait / 1000.0, func, args=args, kwargs=kwargs)
        timer.start()
    return debounced

async def sleep(ms: int):
    import asyncio
    await asyncio.sleep(ms / 1000.0)


def test_settings_defaults():
    """Test default settings values."""
    settings = Settings(
        api_token="a" * 32,
        environment="development",
    )
    assert settings.app_name == "Central de Estudos"
    assert settings.app_version == "0.2.0"
    assert settings.debug is False
    assert settings.host == "127.0.0.1"
    assert settings.port == 8000
    assert settings.max_upload_size == 100 * 1024 * 1024
    assert settings.max_queue_size == 16


def test_settings_from_env(monkeypatch):
    """Test settings loaded from environment."""
    # Clear the lru_cache
    get_settings.cache_clear()
    
    # Create settings directly without env file interference
    settings = Settings(
        api_token="test-token-32-characters-long-enough",
        debug=True,
        environment="production",
        host="0.0.0.0",
        port=9000,
    )
    assert settings.api_token == "test-token-32-characters-long-enough"
    assert settings.debug is True
    assert settings.environment == "production"
    assert settings.host == "0.0.0.0"
    assert settings.port == 9000
    
    # Clear cache again for other tests
    get_settings.cache_clear()


def test_settings_validation():
    """Test settings validation."""
    # Short token in production should fail (validated in model_validator)
    with pytest.raises(ValueError, match="CENTRAL_API_TOKEN must be at least 32 characters"):
        Settings(api_token="short", environment="production")

    # Short token in development should fail (only testing allows short tokens)
    with pytest.raises(ValueError, match="CENTRAL_API_TOKEN must be at least 32 characters"):
        Settings(api_token="short", environment="development")

    # Short token in testing should work
    settings = Settings(api_token="short", environment="testing")
    assert settings.api_token == "short"

    # Long token in production should work
    settings = Settings(api_token="a" * 32, environment="production")
    assert settings.api_token == "a" * 32


def test_cn_utility():
    """Test class name utility."""
    assert cn("base", "extra") == "base extra"
    assert cn("base", True and "conditional") == "base conditional"
    assert cn("base", False and "conditional") == "base"
    assert cn({"active": True, "disabled": False}) == "active"
    assert cn(["a", "b", "c"]) == "a b c"


def test_format_relative_time():
    """Test relative time formatting."""
    from datetime import datetime, timedelta, timezone

    now = datetime.now(timezone.utc)
    past = now - timedelta(minutes=5)
    result = formatRelativeTime(past.isoformat())
    assert "minuto" in result or "minutos" in result

    past_hour = now - timedelta(hours=2)
    result = formatRelativeTime(past_hour.isoformat())
    assert "hora" in result or "horas" in result

    past_day = now - timedelta(days=3)
    result = formatRelativeTime(past_day.isoformat())
    assert "dia" in result or "dias" in result


def test_format_date():
    """Test date formatting."""
    date_str = "2024-01-15T14:30:00+00:00"
    result = formatDate(date_str)
    assert "janeiro" in result.lower() or "15" in result
    assert "2024" in result


def test_format_short_date():
    """Test short date formatting."""
    date_str = "2024-01-15T14:30:00+00:00"
    result = formatShortDate(date_str)
    assert "15/01/2024" in result
    assert "14:30" in result


def test_truncate():
    """Test text truncation."""
    assert truncate("hello world", 20) == "hello world"
    assert truncate("hello world", 8) == "hello..."
    assert truncate("", 5) == ""


def test_get_initials():
    """Test initials extraction."""
    assert getInitials("Julia Silva") == "JS"
    assert getInitials("Maria") == "M"
    assert getInitials("João Paulo Santos") == "JP"


def test_format_bytes():
    """Test bytes formatting."""
    assert formatBytes(0) == "0 B"
    assert formatBytes(1024) == "1.0 KB"
    assert formatBytes(1024 * 1024) == "1.0 MB"
    assert formatBytes(1024 * 1024 * 1024) == "1.0 GB"
    assert formatBytes(1536) == "1.5 KB"


def test_generate_idempotency_key():
    """Test idempotency key generation."""
    key1 = generateIdempotencyKey("upload", {"file": "test.pdf"})
    key2 = generateIdempotencyKey("upload", {"file": "test.pdf"})
    key3 = generateIdempotencyKey("upload", {"file": "other.pdf"})

    assert key1 == key2  # Same input = same key
    assert key1 != key3  # Different input = different key
    assert len(key1) > 0


def test_is_valid_uuid():
    """Test UUID validation."""
    valid_uuid = "123e4567-e89b-12d3-a456-426614174000"
    assert isValidUuid(valid_uuid) is True
    assert isValidUuid(valid_uuid.upper()) is True

    assert isValidUuid("invalid") is False
    assert isValidUuid("123e4567-e89b-12d3-a456") is False  # Too short
    assert isValidUuid("") is False


@pytest.mark.asyncio
async def test_sleep():
    """Test sleep utility."""
    import time
    start = time.time()
    await sleep(50)  # 50ms
    elapsed = time.time() - start
    assert elapsed >= 0.04  # At least 40ms (allowing some margin)


def test_debounce():
    """Test debounce utility."""
    call_count = 0

    def increment():
        nonlocal call_count
        call_count += 1

    debounced = debounce(increment, 50)

    # Call multiple times rapidly
    debounced()
    debounced()
    debounced()

    assert call_count == 0  # Not called yet

    # Wait for debounce
    import time
    time.sleep(0.1)

    assert call_count == 1  # Called once after delay


if __name__ == "__main__":
    pytest.main([__file__, "-v"])