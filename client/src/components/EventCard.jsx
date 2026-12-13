import { Link } from 'react-router-dom';
import { formatDateTime, formatMoney, hasStarted } from '../utils/format.js';
import { isMockEventMode } from '../services/api.js';

export function eventStatus(event) {
  if (hasStarted(event.startsAt)) return { label: 'Started', bookable: false };
  if (event.availableSeats <= 0) return { label: 'Sold out', bookable: false };
  return { label: `${event.availableSeats} seats left`, bookable: true };
}

export default function EventCard({ event }) {
  const status = eventStatus(event);
  return (
    <article className="card flex flex-col p-5">
      <p className="text-sm capitalize text-muted">{event.category}</p>
      <h3 className="mt-1 text-xl leading-snug text-forest">{event.name}</h3>
      <dl className="mt-3 space-y-1 text-sm">
        <div><dt className="sr-only">Venue</dt><dd>{event.venue}</dd></div>
        <div><dt className="sr-only">Date and time</dt><dd className="text-muted">{formatDateTime(event.startsAt)}</dd></div>
      </dl>
      <div className="mt-auto flex items-end justify-between pt-5">
        <div>
          <p className="font-medium">{formatMoney(event.ticketPrice)}</p>
          <p className={`text-xs ${status.bookable || isMockEventMode ? 'text-muted' : 'text-red-700'}`}>
            {isMockEventMode ? 'Sample event · booking disabled' : status.label}
          </p>
        </div>
        <Link to={`/events/${event.id}`} state={{ event }} className={!isMockEventMode && status.bookable ? 'btn-primary' : 'btn-outline'}>
          {isMockEventMode ? 'View sample' : status.bookable ? 'Book now' : 'View details'}
        </Link>
      </div>
    </article>
  );
}
