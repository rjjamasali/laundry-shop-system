import { useEffect, useRef, useState } from "react";
import type { Paginated } from "../../api/types";
import { useDebounced } from "../../hooks/useApiQuery";

interface SearchSelectProps<T extends { id: number }> {
  value: T | null;
  onChange: (value: T | null) => void;
  fetchPage: (search: string) => Promise<Paginated<T>>;
  getLabel: (item: T) => string;
  placeholder?: string;
  invalid?: boolean;
}

export function SearchSelect<T extends { id: number }>({
  value,
  onChange,
  fetchPage,
  getLabel,
  placeholder,
  invalid,
}: SearchSelectProps<T>) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(value ? getLabel(value) : "");
  const [items, setItems] = useState<T[]>([]);
  const [loading, setLoading] = useState(false);
  const debounced = useDebounced(text, 300);
  const boxRef = useRef<HTMLDivElement>(null);
  const fetchRef = useRef(fetchPage);
  fetchRef.current = fetchPage;
  const labelRef = useRef(getLabel);
  labelRef.current = getLabel;

  useEffect(() => {
    setText(value ? labelRef.current(value) : "");
  }, [value]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoading(true);
    fetchRef
      .current(debounced)
      .then((result) => {
        if (active) setItems(result.results);
      })
      .catch(() => {
        if (active) setItems([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, debounced]);

  useEffect(() => {
    function onDocMouseDown(event: MouseEvent) {
      if (boxRef.current && !boxRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", onDocMouseDown);
    return () => document.removeEventListener("mousedown", onDocMouseDown);
  }, []);

  return (
    <div className="search-select" ref={boxRef}>
      <input
        className={`input${invalid ? " invalid" : ""}`}
        value={text}
        placeholder={placeholder}
        onFocus={() => setOpen(true)}
        onChange={(event) => {
          setText(event.target.value);
          setOpen(true);
        }}
      />
      {open ? (
        <div className="ss-dropdown">
          {loading ? (
            <div className="ss-empty">Searching…</div>
          ) : items.length === 0 ? (
            <div className="ss-empty">No matches found.</div>
          ) : (
            items.map((item) => (
              <div
                key={item.id}
                className={`ss-option${value?.id === item.id ? " selected" : ""}`}
                onMouseDown={(event) => {
                  event.preventDefault();
                  onChange(item);
                  setOpen(false);
                }}
              >
                {labelRef.current(item)}
              </div>
            ))
          )}
        </div>
      ) : null}
    </div>
  );
}
