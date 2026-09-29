'use strict';

/**
 * Template Selector - Step 2 of the Workout Generation Pipeline
 * Selects the most appropriate workout template based on profile analysis.
 * Deterministic: selects based on Days, Goal, Experience, Priority - NOT days alone.
 */

const templates = require('./data/workout-templates.json').templates;

/**
 * Select the most appropriate workout template for the analyzed profile.
 * @param {Object} analyzedProfile - The output from profile-analyzer
 * @returns {Object} Selected template with day configurations
 */
function selectTemplate(analyzedProfile) {
  const { experience, goal, availableDays, priorityMuscle } = analyzedProfile;

  // Filter templates by experience
  let eligible = templates.filter(t => {
    return t.applicableExperience.includes(experience);
  });

  // Filter templates by required days (must match exactly or be the closest lower)
  eligible = eligible.filter(t => t.requiredDays <= availableDays);

  // Filter templates by goal compatibility
  eligible = eligible.filter(t => {
    return t.applicableGoals.includes(goal);
  });

  // If priority muscle is specified and template supports it, prefer priority-muscle templates
  if (priorityMuscle !== 'no_preference') {
    const priorityEligible = eligible.filter(t => t.priorityMuscleEligible);
    if (priorityEligible.length > 0) {
      eligible = priorityEligible;
    }
  }

  // Score and select the best template
  let bestTemplate = null;
  let bestScore = -1;

  for (const template of eligible) {
    let score = 0;

    // Prefer exact day match
    if (template.requiredDays === availableDays) {
      score += 100;
    } else {
      // Prefer closest match (fewer days than available is better than too many)
      score += (template.requiredDays / availableDays) * 50;
    }

    // Prefer higher difficulty compatibility
    if (template.applicableExperience.includes(experience)) {
      score += 30;
    }

    // Prefer templates with more days for advanced users
    if (experience === 'advanced') {
      score += template.requiredDays * 10;
    }

    // Prefer templates with fewer days for beginners
    if (experience === 'beginner') {
      score += (6 - template.requiredDays) * 5;
    }

    if (score > bestScore) {
      bestScore = score;
      bestTemplate = template;
    }
  }

  // Fallback to the template with the closest requiredDays
  if (!bestTemplate) {
    bestTemplate = getFallbackTemplate(availableDays, experience, goal);
  }

  // Deep clone to avoid mutation
  return JSON.parse(JSON.stringify(bestTemplate));
}

/**
 * Fallback template selection when no perfect match is found.
 */
function getFallbackTemplate(availableDays, experience, goal) {
  // Sort templates by day match
  const sorted = [...templates].sort((a, b) => {
    const aDiff = Math.abs(a.requiredDays - availableDays);
    const bDiff = Math.abs(b.requiredDays - availableDays);
    if (aDiff !== bDiff) return aDiff - bDiff;

    // Prefer templates matching experience
    const aExp = a.applicableExperience.includes(experience) ? 0 : 1;
    const bExp = b.applicableExperience.includes(experience) ? 0 : 1;
    return aExp - bExp;
  });

  return JSON.parse(JSON.stringify(sorted[0] || templates[0]));
}

/**
 * Get all available templates (for admin/display purposes).
 */
function getAllTemplates() {
  return JSON.parse(JSON.stringify(templates));
}

module.exports = {
  selectTemplate,
  getAllTemplates
};