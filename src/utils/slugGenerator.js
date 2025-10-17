/**
 * Generate a unique slug for an application
 * @param {string} name - The application name
 * @param {string} userId - The user ID
 * @returns {string} A unique slug
 */
export const generateSlug = (name, userId) => {
  // Clean the name: remove special characters, convert to lowercase, replace spaces with hyphens
  const cleanName = name
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '') // Remove special characters except spaces and hyphens
    .replace(/\s+/g, '-') // Replace spaces with hyphens
    .replace(/-+/g, '-') // Replace multiple hyphens with single hyphen
    .replace(/^-|-$/g, '') // Remove leading/trailing hyphens

  // Generate a short hash from user ID and timestamp
  const timestamp = Date.now().toString(36)
  const userHash = userId.slice(-8) // Use last 8 characters of user ID
  const randomSuffix = Math.random().toString(36).substring(2, 6)
  
  // Combine clean name with hash
  const slug = cleanName 
    ? `${cleanName}-${timestamp}${randomSuffix}`
    : `app-${userHash}-${timestamp}${randomSuffix}`

  return slug
}

/**
 * Validate if a slug is valid
 * @param {string} slug - The slug to validate
 * @returns {boolean} Whether the slug is valid
 */
export const isValidSlug = (slug) => {
  // Slug should be 3-50 characters, contain only lowercase letters, numbers, and hyphens
  // Should not start or end with hyphen
  const slugRegex = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/
  return slug && slug.length >= 3 && slug.length <= 50 && slugRegex.test(slug)
}

/**
 * Clean a user-provided slug
 * @param {string} slug - The slug to clean
 * @returns {string} The cleaned slug
 */
export const cleanSlug = (slug) => {
  return slug
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '') // Remove invalid characters
    .replace(/-+/g, '-') // Replace multiple hyphens with single hyphen
    .replace(/^-|-$/g, '') // Remove leading/trailing hyphens
    .substring(0, 50) // Limit length
}