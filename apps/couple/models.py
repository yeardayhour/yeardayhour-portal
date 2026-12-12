from typing import Optional
from pydantic import BaseModel, Field

class SavingsCreate(BaseModel):
    amount: int = Field(..., gt=0, description="아낀 금액 (원)")
    title: str = Field(..., min_length=1, max_length=100, description="항목 제목")
    description: Optional[str] = Field(None, description="상세 사유")
    date: Optional[str] = Field(None, description="날짜 YYYY-MM-DD (미지정시 KST 오늘)")
    category: Optional[str] = Field("기타", description="카테고리")
    author: Optional[str] = Field("우리", description="누가 아꼈는지")

class SavingsUpdate(BaseModel):
    amount: Optional[int] = Field(None, gt=0)
    title: Optional[str] = Field(None, min_length=1)
    description: Optional[str] = None
    date: Optional[str] = None
    category: Optional[str] = None
    author: Optional[str] = None

class MeetingToggle(BaseModel):
    date: str = Field(..., description="만난 날짜 YYYY-MM-DD")
    note: Optional[str] = Field(None, description="데이트 메모")
    location: Optional[str] = Field(None, description="데이트 장소")
    mood_icon: Optional[str] = Field("❤️", description="이모지")

class MeetingUpdate(BaseModel):
    note: Optional[str] = None
    location: Optional[str] = None
    mood_icon: Optional[str] = None

class SettingsUpdate(BaseModel):
    start_date: Optional[str] = None
    couple_title: Optional[str] = None
    partner1: Optional[str] = None
    partner2: Optional[str] = None
    theme: Optional[str] = None
