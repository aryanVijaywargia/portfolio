import { CV } from "content/cv";
import { create } from "zustand";

export type ResumeSectionInViewStore = {
  sections: {
    [T: string]: { showing: boolean; centerVisible: boolean; fullyVisible: boolean };
  };
  filter:
    | "relevant"
    | "all"
    | "web / tech dev"
    | "management"
    | "restaurant"
    // | "tech support"
    | "entrepreneurial";
  selectFilter: (filter: ResumeSectionInViewStore["filter"][0]) => void;
  updateSection: (
    id: keyof ResumeSectionInViewStore["sections"],
    showing: boolean,
    centerVisible: boolean,
    fullyVisible: boolean
  ) => void;
  toggleSectionShowing: (id: keyof ResumeSectionInViewStore["sections"]) => void;
  showSection: (id: keyof ResumeSectionInViewStore["sections"]) => void;
};

/** Only filters that at least one entry carries, so no filter leads to an empty page. */
export const RESUME_FILTERS = Array.from(
  new Set([
    "all",
    ...[...CV.eduction, ...CV.experience, ...CV.projects, ...CV.certifications].flatMap(
      ({ type }) => type
    ),
  ])
);

export const useResumeSectionInView = create<ResumeSectionInViewStore>((set) => ({
  sections: {
    intro: { showing: true, centerVisible: false, fullyVisible: false },
    experience: { showing: true, centerVisible: false, fullyVisible: false },
    projects: { showing: true, centerVisible: false, fullyVisible: false },
    education: { showing: true, centerVisible: false, fullyVisible: false },
    capabilities: { showing: true, centerVisible: false, fullyVisible: false },
    certifications: { showing: true, centerVisible: false, fullyVisible: false },
    ...(CV.references.length
      ? { references: { showing: true, centerVisible: false, fullyVisible: false } }
      : {}),
    interests: { showing: true, centerVisible: false, fullyVisible: false },
  },
  filter: "relevant",
  selectFilter: (filter) => {
    set({ filter: filter as ResumeSectionInViewStore["filter"] });
  },
  updateSection: (id, showing, centerVisible, fullyVisible) => {
    set((state) => {
      const current = state.sections[id];
      // Every section reports once on mount. Skipping the reports that change
      // nothing saves re-rendering the whole resume while it loads.
      if (
        current?.showing === showing &&
        current.centerVisible === centerVisible &&
        current.fullyVisible === fullyVisible
      ) {
        return state;
      }
      return {
        sections: { ...state.sections, [id]: { showing, centerVisible, fullyVisible } },
      };
    });
  },
  toggleSectionShowing: (id) => {
    set(({ sections }) => ({
      sections: { ...sections, [id]: { ...sections[id], showing: !sections[id].showing } },
    }));
  },
  showSection: (id) => {
    set(({ sections }) => ({
      sections: { ...sections, [id]: { ...sections[id], showing: true } },
    }));
  },
}));
