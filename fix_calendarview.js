const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, 'components', 'CalendarView.tsx');
let content = fs.readFileSync(filePath, 'utf8');

// Normalize all line endings to \n
content = content.replace(/\r\n/g, '\n');

// Find where the clean body code starts (after all the duplication)
// Look for the timeSlots array which is the first clean piece after the mess
const timeSlotsIndex = content.indexOf("// Time slots for weekly view");
const restOfFile = timeSlotsIndex !== -1 ? content.substring(timeSlotsIndex) : null;

if (!restOfFile) {
  console.error('Could not find timeSlots anchor');
  process.exit(1);
}

const cleanTop = `import { fetchWithAuth } from '../lib/apiClient';
import { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { ChevronLeft, ChevronRight, Calendar as CalendarIcon, Clock } from 'lucide-react';
import type { User } from '../App';
import { ReservationDetailsModal } from './ReservationDetailsModal';
import { EventTooltip } from './EventTooltip';

interface CalendarViewProps {
  currentUser: User;
}

type ViewMode = 'week' | 'month' | 'threeDay';

interface EventDetails {
  id: string;
  facility: string;
  date: Date;
  timeStart: string;
  timeEnd: string;
  purpose: string;
  status: 'approved' | 'pending' | 'rejected';
  requester: string;
  attendees?: number;
  equipment?: string[];
  personnel?: string[];
  description?: string;
  department?: string;
}

export function CalendarView({ currentUser }: CalendarViewProps) {
  const [viewMode, setViewMode] = useState<ViewMode>('month');
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());
  const [currentMonth, setCurrentMonth] = useState<Date>(new Date());
  const [selectedEvent, setSelectedEvent] = useState<EventDetails | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [hoveredEventId, setHoveredEventId] = useState<string | null>(null);
  const [events, setEvents] = useState<EventDetails[]>([]);
  // Staff-only: reservationIds where this staff member is needed
  const [staffNeededDates, setStaffNeededDates] = useState<{ date: Date; eventName: string; facility: string; reservationId: string }[]>([]);

  const isStaff = currentUser.role === 'staff';

  // Fetch live bookings from database
  useEffect(() => {
    fetchWithAuth('/api/bookings')
      .then(res => res.json())
      .then(data => {
        if (!Array.isArray(data)) { setEvents([]); return; }
        const active = data.filter((b: any) => b.status !== 'rejected');
        const mapped: EventDetails[] = active.map((b: any) => {
          const startDate = new Date(b.timeStart);
          const endDate = new Date(b.timeEnd);
          return {
            id: b.id,
            facility: b.facility?.name || 'Unknown',
            date: startDate,
            timeStart: String(startDate.getHours()).padStart(2,'0') + ':' + String(startDate.getMinutes()).padStart(2,'0'),
            timeEnd: String(endDate.getHours()).padStart(2,'0') + ':' + String(endDate.getMinutes()).padStart(2,'0'),
            purpose: b.purpose,
            status: b.status as 'approved' | 'pending' | 'rejected',
            requester: b.user?.name || 'Unknown',
            attendees: b.expectedAttendees,
            department: b.user?.department || '',
            description: b.purpose,
          };
        });
        setEvents(mapped);
      })
      .catch(err => console.error('Failed to fetch calendar events:', err));
  }, []);

  // For staff users: fetch their personnel assignment notifications
  // NOTE: must pass userEmail - the API requires it
  useEffect(() => {
    if (!isStaff) return;
    fetchWithAuth('/api/notifications?userEmail=' + encodeURIComponent(currentUser.email))
      .then(res => res.json())
      .then(data => {
        if (!Array.isArray(data)) return;
        const assignments = data.filter((n: any) =>
          n.type === 'personnel' || n.type === 'staff_assignment' ||
          (n.message && (n.message.toLowerCase().includes('needed') || n.message.toLowerCase().includes('assigned')))
        );
        const dates = assignments
          .filter((n: any) => n.reservation && n.reservation.timeStart && n.reservationId)
          .map((n: any) => ({
            date: new Date(n.reservation.timeStart),
            eventName: n.reservation.purpose || 'Event',
            facility: (n.reservation.facility && n.reservation.facility.name) || 'Venue',
            reservationId: n.reservationId,
          }));
        setStaffNeededDates(dates);
      })
      .catch(() => {});
  }, [isStaff, currentUser.email]);

`;

const newContent = cleanTop + restOfFile;
fs.writeFileSync(filePath, newContent, 'utf8');
console.log('CalendarView.tsx rebuilt successfully. Total lines:', newContent.split('\n').length);
