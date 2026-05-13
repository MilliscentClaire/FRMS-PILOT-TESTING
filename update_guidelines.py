import os

# Update DataDictionary.md
dict_path = r'guidelines\DataDictionary.md'
with open(dict_path, 'r', encoding='utf-8') as f:
    content = f.read()

replacements = {
    '## 3. Reservation\n': '## 3. Reservation Request\n',
    'Reservation Information': 'Reservation Request Information',
    'Reservation ID': 'Reservation Request ID',
    'Reservation.id': 'ReservationRequest.id',
    'references Reservation.': 'references ReservationRequest.',
    '| "Reservation")': '| "ReservationRequest")',
    '{Reservation}': '{ReservationRequest}',
    '\nReservation = User.id': '\nReservationRequest = User.id',
    '| `Reservation` |': '| `ReservationRequest` |',
}

for old, new in replacements.items():
    content = content.replace(old, new)

with open(dict_path, 'w', encoding='utf-8') as f:
    f.write(content)


# Update DatabaseDesign.md
design_path = r'guidelines\DatabaseDesign.md'
with open(design_path, 'r', encoding='utf-8') as f:
    content = f.read()

design_replacements = {
    'RESERVATION (reservationId PK': 'RESERVATION_REQUEST (reservationRequestId PK',
    'reservationId FK -> RESERVATION.reservationId': 'reservationRequestId FK -> RESERVATION_REQUEST.reservationRequestId',
    'reservationId FK → RESERVATION.reservationId': 'reservationRequestId FK → RESERVATION_REQUEST.reservationRequestId',
    'RESERVATION {': 'RESERVATION_REQUEST {',
    'uuid     reservationId  PK': 'uuid     reservationRequestId  PK',
    'uuid     reservationId  FK': 'uuid     reservationRequestId  FK',
    'USER ||--o{ RESERVATION ': 'USER ||--o{ RESERVATION_REQUEST ',
    'FACILITY ||--o{ RESERVATION ': 'FACILITY ||--o{ RESERVATION_REQUEST ',
    'RESERVATION ||--o{': 'RESERVATION_REQUEST ||--o{',
    '`RESERVATION`': '`RESERVATION_REQUEST`',
    '### RESERVATION\n': '### RESERVATION_REQUEST\n',
    '| `reservationId` |': '| `reservationRequestId` |',
    '| `Reservation` |': '| `ReservationRequest` |',
    '| `RESERVATION` |': '| `RESERVATION_REQUEST` |'
}

for old, new in design_replacements.items():
    content = content.replace(old, new)

with open(design_path, 'w', encoding='utf-8') as f:
    f.write(content)

print("Files updated successfully.")
