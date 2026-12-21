import uuid


from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
import jwt
from jwt import PyJWKClient


from app.core.settings import settings


# =============================================================================
# verify_jwt.py: "who is making this request?"
# =============================================================================
# get_current_user_id is a FastAPI dependency for any route that needs a
# logged-in user:
#
#     current_user_id: UUID = Depends(get_current_user_id)
#
# How it works:
#   1. HTTPBearer pulls the token out of "Authorization: Bearer <token>".
#      No header -> 401.
#   2. PyJWKClient fetches Supabase's PUBLIC signing keys from
#      <SUPABASE_PROJECT_URL>/auth/v1/.well-known/jwks.json (cached; one client
#      for the whole app) and picks the key matching the token's "kid" header.
#   3. jwt.decode verifies the signature, expiry (exp), audience
#      ("authenticated") and issuer, and raises if any check fails -> 401.
#   4. Returns the "sub" claim: the user's UUID (same as auth.users.id and
#      our users table id).
#
# Only trust "sub" for identity. user_metadata in the token is user-editable,
# so read profile data from the DB by id instead.
# =============================================================================



jwks_url = f"{settings.SUPABASE_PROJECT_URL}/auth/v1/.well-known/jwks.json"
jwks_client = PyJWKClient(jwks_url)

def get_current_user_id(credentials: HTTPAuthorizationCredentials = Depends(HTTPBearer(auto_error=False))) -> uuid.UUID:
    if credentials is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing Authorization header.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    token = credentials.credentials

    try:
        signing_key = jwks_client.get_signing_key_from_jwt(token).key
        
        claims = jwt.decode( # Here claims is a dict containing the decoded JWT payload
            token,
            signing_key,
            algorithms=["ES256", "RS256"],  # Just allow the two algorithms just to be safe.
            audience="authenticated",
            issuer=f"{settings.SUPABASE_PROJECT_URL}/auth/v1",
        )

    except jwt.ExpiredSignatureError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token expired.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    except jwt.PyJWKClientError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Could not find a matching key for the token.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    except jwt.InvalidTokenError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    return uuid.UUID(claims["sub"]) # Sub is the user's UUID. It's the same as auth.users.id and your users table's id.



"""
Claim is a payload that shows the metadata of the token and information about the user.

This is an example of what the claims look like:


{
    "iss": "https://<your-project>.supabase.co/auth/v1",   # str: who issued the access token
    "sub": "7f3a9c2e-1b4d-4e8a-9f00-3c5d6e7f8a9b",         # str: THE USER'S ID
    "aud": "authenticated",                                 # str: who it's for
    "exp": 1766325600,                                      # int: expiry, Unix seconds (checked automatically)
    "iat": 1766322000,                                      # int: issued-at, Unix seconds
    "email": "someone@example.com",                         # str
    "phone": "",                                            # str
    "role": "authenticated",                                # str: Postgres role for RLS
    "aal": "aal1",                                          # str: auth level (aal2 = passed 2FA)
    "amr": [{"method": "password", "timestamp": 1766322000}],  # list: how they logged in
    "session_id": "b1c2d3e4-...",                           # str: this login session
    "is_anonymous": False,                                  # bool
    "app_metadata": {                                       # dict: set by Supabase/admins (users CAN'T edit it)
        "provider": "email",
        "providers": ["email"],
    },
    "user_metadata": {                                      # dict: what signUpUser sent (users CAN edit it)
        "first_name": "...",
        "last_name": "...",
        "username": "...",
        "age": ...,
        "university": "...",
        "occupation": "...",
        "occupation_other": "...",
        "email": "...",
        "email_verified": True,
        "sub": "7f3a9c2e-...",
    },
}


"""