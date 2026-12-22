"""The Bearer-token check (get_current_user), with locally signed tokens.

A throwaway EC key stands in for Supabase's signing key; nothing touches the network.
"""

import time
from uuid import UUID

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi import HTTPException
from fastapi.security import HTTPAuthorizationCredentials

import main

SUPABASE_URL = "https://tests.invalid"
USER = "11111111-2222-3333-4444-555555555555"


@pytest.fixture(scope="module")
def key():
    return ec.generate_private_key(ec.SECP256R1())


@pytest.fixture(autouse=True)
def trust_the_local_key(monkeypatch, key):
    monkeypatch.setattr(main, "_signing_key", lambda token, url: key.public_key())


def token(key, **overrides):
    claims = {
        "sub": USER,
        "aud": "authenticated",
        "iss": f"{SUPABASE_URL}/auth/v1",
        "exp": int(time.time()) + 3600,
    }
    claims.update(overrides)
    claims = {k: v for k, v in claims.items() if v is not None}
    return jwt.encode(claims, key, algorithm="ES256")


def check(raw):
    return main.get_current_user(HTTPAuthorizationCredentials(scheme="Bearer", credentials=raw))


def test_a_valid_token_gives_the_user_id(key):
    assert check(token(key)) == UUID(USER)


@pytest.mark.parametrize(
    "overrides",
    [
        {"exp": 1},
        {"aud": "something-else"},
        {"iss": "https://evil.example/auth/v1"},
        {"sub": "not-a-uuid"},
        {"sub": None},
        {"exp": None},
    ],
    ids=["expired", "wrong audience", "wrong issuer", "sub not a uuid", "no sub", "no expiry"],
)
def test_a_bad_token_is_a_401(key, overrides):
    with pytest.raises(HTTPException) as err:
        check(token(key, **overrides))
    assert err.value.status_code == 401


def test_a_token_signed_by_another_key_is_a_401():
    other = ec.generate_private_key(ec.SECP256R1())
    with pytest.raises(HTTPException) as err:
        check(token(other))
    assert err.value.status_code == 401


def test_garbage_is_a_401():
    with pytest.raises(HTTPException) as err:
        check("not.a.jwt")
    assert err.value.status_code == 401


def test_a_token_that_claims_no_algorithm_is_a_401():
    forged = jwt.encode({"sub": USER, "aud": "authenticated", "exp": int(time.time()) + 3600}, key=None, algorithm="none")
    with pytest.raises(HTTPException) as err:
        check(forged)
    assert err.value.status_code == 401


def test_a_missing_header_is_a_401():
    with pytest.raises(HTTPException) as err:
        main.get_current_user(None)
    assert err.value.status_code == 401
    assert err.value.headers == {"WWW-Authenticate": "Bearer"}


def test_without_a_configured_project_url_it_fails_closed(monkeypatch, key):
    monkeypatch.delenv("SUPABASE_URL")
    with pytest.raises(HTTPException) as err:
        check(token(key))
    assert err.value.status_code == 500


def test_an_unreachable_key_server_is_a_503(monkeypatch, key):
    def down(token, url):
        raise jwt.PyJWKClientConnectionError("down")

    monkeypatch.setattr(main, "_signing_key", down)
    with pytest.raises(HTTPException) as err:
        check(token(key))
    assert err.value.status_code == 503
