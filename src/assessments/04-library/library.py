from datetime import date, timedelta
from typing import Optional

from book import Book
from member import Member

LOAN_PERIOD = timedelta(days=14)
FINE_PER_DAY = 0.25


class Loan:
    def __init__(self, book: Book, member: Member, due: date):
        self.book = book
        self.member = member
        self.due = due


class Library:
    def __init__(self):
        self.books: list[Book] = []
        self.members: dict[str, Member] = {}
        self.active_loans: list[Loan] = []

    def add_member(self, member: Member) -> None:
        self.members[member.member_id] = member

    def add_book(self, book: Book) -> None:
        for existing in self.books:
            if existing == book:
                existing.total_copies += book.total_copies
                return
        self.books.append(book)

    def find_book(self, isbn: str) -> Optional[Book]:
        for book in self.books:
            if book.isbn == isbn:
                return book
        return None

    def search(self, query: str) -> list[Book]:
        return [b for b in self.books if query in b.title]

    def checkout(self, member_id: str, isbn: str, today: Optional[date] = None) -> Loan:
        today = today or date.today()
        member = self.members[member_id]
        book = self.find_book(isbn)
        if not member.can_borrow():
            raise PermissionError(f"{member.name} cannot borrow more books")
        book.checkout()
        loan = Loan(book, member, today + LOAN_PERIOD)
        member.loans.append(loan)
        self.active_loans.append(loan)
        return loan

    def return_book(self, member_id: str, isbn: str, today: Optional[date] = None) -> None:
        today = today or date.today()
        member = self.members[member_id]
        for loan in member.loans:
            if loan.book.isbn == isbn:
                days_late = (loan.due - today).days
                if days_late > 0:
                    member.fines += days_late * FINE_PER_DAY
                loan.book.return_copy()
                member.loans.remove(loan)
                self.active_loans.remove(loan)
                return
        raise ValueError(f"{member.name} has no loan for {isbn}")

    def overdue_loans(self, today: date) -> list[Loan]:
        return [loan for loan in self.active_loans if loan.due < today]

    def most_borrowed(self, n: int = 5) -> list[Book]:
        counts: dict[Book, int] = {}
        for loan in self.active_loans:
            counts[loan.book] = counts.get(loan.book, 0) + 1
        return sorted(counts, key=counts.get, reverse=True)[:n]
