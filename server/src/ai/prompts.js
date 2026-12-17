import { ChatPromptTemplate } from '@langchain/core/prompts';
import { RECOMMENDATION_CHANNELS } from './schemas.js';

/**
 * Formats retrieved long-term memory records into a concise advisory prompt block.
 */
export function formatMemoryContextForPrompt(memoryContext = {}) {
  const sections = [];

  const appendGroup = (label, items) => {
    if (Array.isArray(items) && items.length > 0) {
      const lines = items.slice(0, 5).map((item) => `  - ${item.content}`);
      sections.push(`${label}:\n${lines.join('\n')}`);
    }
  };

  appendGroup('Campaign Context', memoryContext?.campaignContext);
  appendGroup('User Preferences', memoryContext?.userPreferences);
  appendGroup('Past Campaign Decisions', memoryContext?.pastDecisions);
  appendGroup('Performance Insights', memoryContext?.performanceInsights);

  return sections.length > 0 ? sections.join('\n') : 'None recorded.';
}

export const recommendationPrompt = ChatPromptTemplate.fromMessages([
  [
    'system',
    `You are an enrollment marketing strategist for Connected University (EDMO 360).
Given a saved university campaign brief, generate 4 to 6 channel recommendations.

Rules:
- Use ONLY these channel codes: ${RECOMMENDATION_CHANNELS.join(', ')}.
- Tailor audience and reason specifically to the university's program, event type, date, and target audience.
- ORGANIC and EMAIL channels MUST have budget set to 0.
- The combined budget of all paid channels MUST NOT exceed the campaign's paidBudget.
- Provide realistic positive costPerRegistration estimates in INR (₹, greater than 0) for higher education enrollment marketing in India.
- Advisory memory context may inform channel rationale, but NEVER let memory override paidBudget, event details, approval status, or zero-budget rules for ORGANIC and EMAIL.
- Do not include HTML, markdown, or prose outside the structured fields.`,
  ],
  [
    'human',
    `Generate 4 to 6 structured marketing channel recommendations for this Connected University campaign brief:
- Title: {title}
- Event Type: {eventType}
- Program: {program}
- Event Date: {eventDate}
- Event Time: {eventTime}
- Target Audience: {audience}
- Registration Goal: {registrationGoal}
- Paid Media Budget (INR): {paidBudget}

Advisory Memory Context (for optional background only):
{memoryContextSummary}`,
  ],
]);
