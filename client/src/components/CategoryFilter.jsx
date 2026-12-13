export default function CategoryFilter({ categories, selected, onSelect }) {
  const options = ['', ...categories];
  return (
    <div role="group" aria-label="Filter by category" className="flex flex-wrap gap-2">
      {options.map((category) => {
        const active = selected === category;
        return (
          <button key={category || 'all'} type="button" aria-pressed={active} onClick={() => onSelect(category)}
            className={`rounded-full border px-4 py-1.5 text-sm capitalize ${active ? 'border-forest bg-forest text-white' : 'border-line bg-white hover:border-forest'}`}>
            {category || 'All'}
          </button>
        );
      })}
    </div>
  );
}
