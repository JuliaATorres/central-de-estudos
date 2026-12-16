import { useState, useRef, useEffect, ReactNode } from 'react';
import { ChevronDown, Check } from 'lucide-react';
import { cn } from '../../utils/helpers';
import { Button } from './Button';

export interface DropdownItem {
  label: string;
  value: string;
  icon?: ReactNode;
  disabled?: boolean;
  danger?: boolean;
}

interface DropdownProps {
  trigger: ReactNode;
  items: DropdownItem[];
  onSelect: (value: string) => void;
  placeholder?: string;
  value?: string;
  disabled?: boolean;
  align?: 'left' | 'right';
  width?: 'trigger' | 'auto' | 'full';
}

export function Dropdown({
  trigger,
  items,
  onSelect,
  placeholder,
  value,
  disabled = false,
  align = 'left',
  width = 'trigger',
}: DropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleItemClick = (item: DropdownItem) => {
    if (item.disabled) return;
    onSelect(item.value);
    setIsOpen(false);
  };

  const selectedItem = items.find((item) => item.value === value);

  return (
    <div ref={dropdownRef} className="relative inline-block" tabIndex={0}>
      <Button
        variant="outline"
        className={cn('w-full justify-between', width === 'full' && 'w-full')}
        onClick={() => !disabled && setIsOpen(!isOpen)}
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label={placeholder}
      >
        {trigger && typeof trigger === 'object' && 'props' in trigger && trigger.props.children
          ? trigger.props.children
          : selectedItem
          ? selectedItem.label
          : placeholder}
        <ChevronDown
          className={cn('h-4 w-4 transition-transform', isOpen && 'rotate-180')}
          aria-hidden="true"
        />
      </Button>

      {isOpen && (
        <div
          className={cn(
            'absolute z-50 mt-1.5 bg-surface rounded-xl border border-rosa-suave shadow-elevated overflow-hidden',
            'animate-scale-in',
            'min-w-[180px]',
            width === 'full' ? 'w-full' : width === 'trigger' ? 'w-[200px]' : 'w-auto',
            align === 'right' ? 'right-0' : 'left-0'
          )}
          role="listbox"
          aria-label={placeholder}
        >
          {items.map((item) => (
            <button
              key={item.value}
              role="option"
              aria-selected={item.value === value}
              aria-disabled={item.disabled}
              onClick={() => handleItemClick(item)}
              disabled={item.disabled}
              className={cn(
                'w-full px-4 py-2.5 text-left text-sm transition-colors flex items-center gap-3',
                'hover:bg-rosa-suave focus:outline-none focus:bg-rosa-suave',
                'first:rounded-t-xl last:rounded-b-xl',
                item.danger && 'text-red-600 hover:bg-red-50 focus:bg-red-50',
                item.disabled && 'opacity-50 cursor-not-allowed text-gray-400'
              )}
            >
              {item.icon && <span className="flex-shrink-0">{item.icon}</span>}
              <span className="flex-1">{item.label}</span>
              {item.value === value && (
                <Check className="h-4 w-4 text-primary flex-shrink-0" aria-hidden="true" />
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  error?: string;
  helperText?: string;
  options: SelectOption[];
  placeholder?: string;
}

export function Select({
  label,
  error,
  helperText,
  options,
  placeholder,
  id,
  className,
  ...props
}: SelectProps) {
  const selectId = id || label?.toLowerCase().replace(/\s+/g, '-');

  return (
    <div className="w-full">
      {label && (
        <label htmlFor={selectId} className="label">
          {label}
        </label>
      )}
      <select
        id={selectId}
        className={cn(
          'input appearance-none bg-no-repeat bg-right pr-10',
          'bg-[url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 width=%2716%27 height=%2716%27 viewBox=%270 0 24 24%27 fill=%27none%27 stroke=%27%23A63870%27 stroke-width=%272%27%3E%3Cpath d=%27M6 9l6 6 6-6%27/%3E%3C/svg%3E")]',
          'bg-center',
          error && 'border-red-500 focus:border-red-500 focus:ring-red-500/20',
          className
        )}
        aria-invalid={error ? 'true' : 'false'}
        aria-describedby={error ? `${selectId}-error` : helperText ? `${selectId}-helper` : undefined}
        {...props}
      >
        {placeholder && (
          <option value="" disabled>
            {placeholder}
          </option>
        )}
        {options.map((option) => (
          <option key={option.value} value={option.value} disabled={option.disabled}>
            {option.label}
          </option>
        ))}
      </select>
      {error && (
        <p id={`${selectId}-error`} className="mt-1.5 text-sm text-red-500" role="alert">
          {error}
        </p>
      )}
      {helperText && !error && (
        <p id={`${selectId}-helper`} className="mt-1.5 text-sm text-gray-500">
          {helperText}
        </p>
      )}
    </div>
  );
}