// Published guidance, in its own words, without group labels already shown and footnote
// marks. Only the notes marked "note" are this site's own words. Both documents are US
// government publications.

export const SOURCES = {
  particle_guide: {
    title: "Air Quality Guide for Particle Pollution (EPA-452/F-23-002, February 2023)",
    publisher: "US EPA",
    url: "https://www.airnow.gov/sites/default/files/2023-03/air-quality-guide-for-particle-pollution_0.pdf",
  },
  schools_chart: {
    title: "Air Quality and Outdoor Activity Guidance for Schools (EPA-456/F-14-003, August 2014)",
    publisher: "US EPA and CDC",
    url: "https://document.airnow.gov/air-quality-and-outdoor-guidance-for-schools.pdf",
  },
};

export const GROUPS = {
  everyone: "Everyone",
  sensitive: "Sensitive groups",
  school: "School children",
};

export const GROUP_IDS = Object.keys(GROUPS);

// The guide's own list of who is at greater risk, shortened to the names it gives.
export const SENSITIVE_GROUPS = "people with heart disease or lung disease, including asthma, older adults, children and teenagers, pregnant people and outdoor workers";

const PARTICLE = {
  good: {
    everyone: ["It’s a great day to be active outside."],
    sensitive: ["It’s a great day to be active outside."],
  },
  moderate: {
    everyone: ["It’s a good day to be active outside."],
    sensitive: ["Unusually sensitive people: Consider making outdoor activities shorter and less intense. Watch for symptoms such as coughing or shortness of breath. These are signs to take it easier."],
  },
  sensitive: {
    // The guide gives advice only to sensitive groups at this level.
    everyone: ["Sensitive groups: Make outdoor activities shorter and less intense. It’s OK to be active outdoors, but take more breaks. Watch for symptoms such as coughing or shortness of breath."],
    sensitive: [
      "Make outdoor activities shorter and less intense. It’s OK to be active outdoors, but take more breaks. Watch for symptoms such as coughing or shortness of breath.",
      "People with asthma: Follow your asthma action plan and keep quick relief medicine handy.",
      "People with heart disease: Symptoms such as palpitations, shortness of breath, or unusual fatigue may indicate a serious problem. If you have any of these, contact your health care provider.",
    ],
  },
  unhealthy: {
    everyone: ["Reduce long or intense activities. Take more breaks during outdoor activities."],
    sensitive: ["Avoid long or intense outdoor activities. Consider rescheduling or moving activities indoors."],
  },
  very_unhealthy: {
    everyone: ["Avoid long or intense activities. Consider rescheduling or moving activities indoors."],
    sensitive: ["Avoid all physical activity outdoors. Reschedule to a time when air quality is better or move activities indoors."],
  },
  hazardous: {
    everyone: ["Avoid all physical activity outdoors."],
    sensitive: [
      "Avoid all physical activity outdoors.",
      "Remain indoors and keep activity levels low. Follow tips for keeping particle levels low indoors.",
    ],
  },
};

const SCHOOLS = {
  good: ["Great day to be active outside!"],
  moderate: [
    "Good day to be active outside!",
    "Students who are unusually sensitive to air pollution could have symptoms.",
  ],
  sensitive: [
    "It’s OK to be active outside, especially for short activities such as recess and physical education (PE).",
    "For longer activities such as athletic practice, take more breaks and do less intense activities. Watch for symptoms and take action as needed.",
    "Students with asthma should follow their asthma action plans and keep their quick-relief medicine handy.",
  ],
  unhealthy: [
    "For all outdoor activities, take more breaks and do less intense activities.",
    "Consider moving longer or more intense activities indoors or rescheduling them to another day or time. Watch for symptoms and take action as needed.",
    "Students with asthma should follow their asthma action plans and keep their quick-relief medicine handy.",
  ],
  very_unhealthy: ["Move all activities indoors or reschedule them to another day."],
};

export class Guidance {
  /**
   * The published lines for one air category and one group of people.
   *
   * :return: { lines, source, note }. note is this site's own remark, or "".
   */
  static forCategory(category, group) {
    if (group === "school" && SCHOOLS[category]) {
      return { lines: SCHOOLS[category], source: SOURCES.schools_chart, note: "" };
    }
    if (group === "school") {
      return {
        lines: PARTICLE[category].everyone,
        source: SOURCES.particle_guide,
        note: "The schools chart stops at Very Unhealthy, where it already says to move all activities indoors. This line is from EPA’s guide for the general public.",
      };
    }
    return {
      lines: PARTICLE[category][group],
      source: SOURCES.particle_guide,
      note: group === "everyone" && category === "sensitive"
        ? "At this level the guide gives advice only for sensitive groups."
        : "",
    };
  }
}
