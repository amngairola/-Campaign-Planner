import { AppError } from '../utils/errors.js';
import { VALID_MEMORY_TYPES } from '../utils/memoryConstants.js';

export function validateMemoryPayload({ memoryType, content, metadata = {} } = {}) {
  const normalizedType = typeof memoryType === 'string' ? memoryType.trim().toUpperCase() : '';
  if (!VALID_MEMORY_TYPES.includes(normalizedType)) {
    throw new AppError(
      `Invalid memoryType. Must be one of: ${VALID_MEMORY_TYPES.join(', ')}.`,
      400
    );
  }

  const normalizedContent = typeof content === 'string' ? content.trim() : '';
  if (normalizedContent.length < 3 || normalizedContent.length > 2000) {
    throw new AppError('Memory content must be between 3 and 2000 characters.', 400);
  }

  const safeMetadata =
    metadata && typeof metadata === 'object' && !Array.isArray(metadata) ? metadata : {};

  return {
    memoryType: normalizedType,
    content: normalizedContent,
    metadata: safeMetadata,
  };
}

export function normalizeMemoryTypeFilter(memoryType) {
  if (!memoryType) return undefined;
  const normalizedType = memoryType.toString().trim().toUpperCase();
  if (!VALID_MEMORY_TYPES.includes(normalizedType)) {
    throw new AppError(
      `Invalid memoryType. Must be one of: ${VALID_MEMORY_TYPES.join(', ')}.`,
      400
    );
  }
  return normalizedType;
}
