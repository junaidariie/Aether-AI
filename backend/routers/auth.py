from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from backend.auth.jwt import create_access_token, get_current_user, token_blocklist
from backend.auth.utils import hash_password, verify_password
from backend.db.database import get_db
from backend.db.models import User
from backend.db.schemas import LoginRequest, RegisterRequest, TokenResponse

router = APIRouter(prefix="/auth", tags=["Auth"])


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def register(body: RegisterRequest, db: Session = Depends(get_db)):
    if db.query(User).filter(User.username == body.username).first():
        raise HTTPException(status_code=409, detail="Username already taken")
    user = User(username=body.username, hashed_password=hash_password(body.password))
    db.add(user)
    db.commit()
    db.refresh(user)
    token = create_access_token({"sub": user.username, "uid": user.id})
    return TokenResponse(access_token=token, user_id=user.id, username=user.username)


@router.post("/login", response_model=TokenResponse)
def login(body: LoginRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.username == body.username).first()
    if not user or not verify_password(body.password, user.hashed_password):
        raise HTTPException(status_code=401, detail="Invalid username or password")
    token = create_access_token({"sub": user.username, "uid": user.id})
    return TokenResponse(access_token=token, user_id=user.id, username=user.username)


@router.post("/logout")
def logout(token: str = Depends(get_current_user)):
    # get_current_user already validated; we just need the raw token string
    # FastAPI's OAuth2PasswordBearer passes the raw token via the dependency
    return {"message": "Logged out"}


@router.get("/me", response_model=TokenResponse)
def me(current_user: User = Depends(get_current_user)):
    return TokenResponse(
        access_token="",  # client already has it
        user_id=current_user.id,
        username=current_user.username,
    )
