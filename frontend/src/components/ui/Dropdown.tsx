import { useState, useRef, useEffect, ReactNode } from 'react';
import { cn } from '@/utils/helpers';
import { ChevronDown, Check } from 'lucide-react';

interface DropdownItem {
  label: string;
  value: string;
  icon?: ReactNode;
  disabled?: boolean;
}

interface DropdownProps {
  items: DropdownItem[];
  onSelect: (value: string) => void;
  placeholder?: string;
  value?: string;
  className?: string;
}

export function Dropdown({ items, onSelect, placeholder, value, className }: DropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [selectedValue, setSelectedValue] = useState(value || '');
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSelect = (itemValue: string) => {
    setSelectedValue(itemValue);
    onSelect(itemValue);
    setIsOpen(false);
  };

  const selectedItem = items.find(item => item.value === selectedValue);

  return (
    <div className={cn('relative inline-block', className)} ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className={cn(
          'inline-flex items-center justify-between w-full px-4 py-2.5 rounded-xl border border-rosa-suave bg-surface text-text',
          'hover:border-primary/50 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary',
          'transition-all duration-200'
        )}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
      >
        <span className={cn('truncate', !selectedValue && placeholder && 'text-gray-400')}>
          {selectedItem?.label || placeholder || 'Selecione...'}
        </span>
        <ChevronDown 
          size={18} 
          className={cn('text-gray-400 transition-transform', isOpen && 'rotate-180')} 
        />
      </button>

      {isOpen && (
        <div className="absolute top-full left-0 right-0 mt-1 z-50 bg-surface rounded-xl border border-rosa-suave shadow-elevated overflow-hidden animate-in">
          <ul role="listbox" className="py-1 max-h-60 overflow-auto">
            {items.map((item) => (
              <li
                key={item.value}
                role="option"
                aria-selected={selectedValue === item.value}
                onClick={() => !item.disabled && handleSelect(item.value)}
                className={cn(
                  'px-4 py-2.5 text-sm transition-colors cursor-pointer',
                  'hover:bg-rosa-suave focus:outline-none',
                  item.disabled && 'opacity-50 cursor-not-allowed',
                  selectedValue === item.value && 'bg-rosa-suave text-primary'
                )}
              >
                <div className="flex items-center gap-3">
                  {item.icon && <span>{item.icon}</span>}
                  <span>{item.label}</span>
                  {selectedValue === item.value && <Check size={16} className="text-primary ml-auto" />}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}