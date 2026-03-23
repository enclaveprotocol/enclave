export type FormattedTimestamp = {
  label: string;
  title: string;
  dateTime: string;
};

export function formatPostTimestamp(value?: string): FormattedTimestamp {
  const date = value ? new Date(value) : new Date();

  if (Number.isNaN(date.getTime())) {
    return {
      label: "Unknown time",
      title: value ?? "",
      dateTime: value ?? "",
    };
  }

  const label = date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });

  return {
    label,
    title: date.toLocaleString(),
    dateTime: date.toISOString(),
  };
}
