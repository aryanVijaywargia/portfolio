
export interface TimelineEvent {
  date: string;
  heading: string;
  description: string;
  Icon: null; // Replace 'IconType' with the Angular equivalent of the React icons you are using
}

export interface TimelineObject {
  [year: string]: TimelineEvent[];
}

export const TIMELINEOBJECT: TimelineObject = {
  "2019": [
    {
      date: "2019-07-01",
      heading: "Started B.Tech at NIT Agartala",
      description:
        "Began my journey in Computer Science & Engineering at National Institute of Technology Agartala.",
      Icon: null,
    },
  ],
};
