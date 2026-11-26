from datetime import datetime, timedelta
from typing import Optional

from interval import TimeSlot, merge_slots

WORK_START_HOUR = 9
WORK_END_HOUR = 17


class Room:
    def __init__(self, name: str, capacity: int):
        self.name = name
        self.capacity = capacity
        self.bookings: list[tuple[TimeSlot, str]] = []  # (slot, organizer)


class Scheduler:
    def __init__(self, rooms: list[Room]):
        self.rooms = {room.name: room for room in rooms}

    def is_free(self, room: Room, slot: TimeSlot) -> bool:
        return all(not slot.overlaps(booked) for booked, _ in room.bookings)

    def book(self, room_name: str, slot: TimeSlot, organizer: str, attendees: int) -> bool:
        room = self.rooms[room_name]
        if attendees > room.capacity:
            return False
        if self.is_free(room, slot):
            room.bookings.append((slot, organizer))
            return True
        return False

    def find_room(self, slot: TimeSlot, attendees: int) -> Optional[Room]:
        """Smallest free room that fits everyone, or None."""
        candidates = [
            room
            for room in self.rooms.values()
            if room.capacity >= attendees and self.is_free(room, slot)
        ]
        return min(candidates, key=lambda room: room.capacity)

    def cancel_all_for(self, organizer: str) -> int:
        removed = 0
        for room in self.rooms.values():
            for booking in room.bookings:
                if booking[1] == organizer:
                    room.bookings.remove(booking)
                    removed += 1
        return removed

    def free_slots(self, room_name: str, day: datetime, length: timedelta) -> list[TimeSlot]:
        """Free gaps of at least `length` in the room during working hours on `day`."""
        room = self.rooms[room_name]
        day_start = day.replace(hour=WORK_START_HOUR, minute=0)
        day_end = day.replace(hour=WORK_END_HOUR, minute=0)

        busy = merge_slots(sorted((slot for slot, _ in room.bookings), key=lambda s: s.start))
        gaps = []
        cursor = day_start
        for slot in busy:
            if slot.start - cursor >= length:
                gaps.append(TimeSlot(cursor, slot.start))
            cursor = slot.end
        if day_end - cursor >= length:
            gaps.append(TimeSlot(cursor, day_end))
        return gaps
