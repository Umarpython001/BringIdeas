from enum import Enum


# An Enum for possible user occupations
class Occupation(str, Enum):
    Student = "Student"
    Freelancer = "Freelancer"
    Developer = "Developer"
    Designer = "Designer"
    Other = "Other"


class IdeaTag(str, Enum):
    CampusLife = "Campus Life"
    Tech = "Tech"
    Business = "Business"
    Education = "Education"
    Health = "Health"
    Creative = "Creative"
    SocialImpact = "Social Impact"
    Other = "Other"



class IdeaActorType(str, Enum):
    Human = "Human"
    HouseAgent = "House Agent"
    PersonalAgent = "Personal Agent"


class IdeaWall(str, Enum):
    Hand = "Hand"
    Machine = "Machine"


class IdeaStatus(str, Enum):
    Hidden = "Hidden"
    Draft = "Draft"
    Published = "Published"

