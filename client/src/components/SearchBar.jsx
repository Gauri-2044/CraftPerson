export default function SearchBar({ value, onChange }) {
  return (
    <form role="search" onSubmit={(e) => e.preventDefault()} className="w-full">
      <label htmlFor="event-search" className="sr-only">Search events by name</label>
      <input id="event-search" type="search" className="input rounded-full px-5 py-3" placeholder="Search by event name"
        value={value} onChange={(e) => onChange(e.target.value)} />
    </form>
  );
}
