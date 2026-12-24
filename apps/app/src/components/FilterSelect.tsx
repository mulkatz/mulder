export function FilterSelect({
	label,
	onChange,
	options,
	value,
}: {
	label: string;
	onChange: (value: string) => void;
	options: { value: string; label: string }[];
	value: string;
}) {
	return (
		<label className="field inline-flex h-9 items-center gap-2 px-3 text-sm">
			<span className="text-text-subtle">{label}</span>
			<select
				className="bg-transparent text-text outline-none"
				onChange={(event) => onChange(event.target.value)}
				value={value}
			>
				{options.map((option) => (
					<option key={option.value} value={option.value}>
						{option.label}
					</option>
				))}
			</select>
		</label>
	);
}
