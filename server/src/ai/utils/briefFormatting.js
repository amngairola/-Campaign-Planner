export const EVENT_TYPE_LABELS = Object.freeze({
  OPEN_HOUSE: 'Open House',
  WEBINAR: 'Live Webinar',
  CAMPUS_TOUR: 'Campus Tour',
  INFO_SESSION: 'Information Session',
  ADMISSIONS_FAIR: 'Admissions Fair',
  WORKSHOP: 'Program Workshop',
});

export function formatBriefDate(eventDate, fallback = 'upcoming event date') {
  if (!eventDate) return fallback;
  const parsed = new Date(eventDate);
  if (Number.isNaN(parsed.getTime())) return fallback;
  return parsed.toISOString().slice(0, 10);
}

export function formatBriefDateTime(campaignBrief) {
  const datePart = formatBriefDate(campaignBrief?.eventDate, 'Upcoming Date');
  const timePart = campaignBrief?.eventTime || 'Scheduled Time';
  return `${datePart} at ${timePart}`;
}
