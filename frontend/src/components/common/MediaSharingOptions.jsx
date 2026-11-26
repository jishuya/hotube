import { Icon } from '@iconify/react';

const familyOptions = [['mom', '엄마가족'], ['dad', '아빠가족']];
const adminOptions = [...familyOptions, ['couple', '부부']];

export default function MediaSharingOptions({ sharedWith, onChange, canShareCoupleOnly, disabled }) {
  const options = canShareCoupleOnly ? adminOptions : familyOptions;

  return (
    <div className={`grid gap-1.5 ${canShareCoupleOnly ? 'grid-cols-3' : 'grid-cols-2'}`}>
      {options.map(([value, label]) => {
        const selected = value === 'couple' ? sharedWith?.length === 0 : Boolean(sharedWith?.includes(value));
        const select = () => {
          if (canShareCoupleOnly) {
            onChange(value === 'couple' ? [] : [value]);
          } else {
            onChange(selected ? sharedWith.filter((family) => family !== value) : [...(sharedWith ?? []), value]);
          }
        };

        return (
          <button
            key={value}
            type="button"
            onClick={select}
            disabled={disabled}
            aria-pressed={selected}
            className={`min-h-10 whitespace-nowrap rounded-xl border px-1 py-2 text-xs font-bold sm:text-sm ${selected ? 'border-primary bg-primary/10 text-primary' : 'border-border text-text-secondary'}`}
          >
            <Icon icon={selected ? 'mdi:checkbox-marked-circle' : 'mdi:checkbox-blank-circle-outline'} className="mr-1 inline" />
            {label}
          </button>
        );
      })}
    </div>
  );
}
