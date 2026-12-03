/** Curated whitelist of approved Educational YouTube Channels for StudyOS Focus Lock.
 * Every YouTube channel ID starting with "UC" has a built-in uploads playlist starting with "UU".
 * Using youtube-nocookie.com keeps playback distraction-free inside Focus Lock. */

export interface EduYouTubeChannel {
  id: string;
  name: string;
  category: "CBSE 9-10" | "JEE / NEET" | "General & Science" | "UPSC / Govt";
  channelId: string;
  uploadsPlaylistId: string;
  description: string;
  badgeColor: string;
}

export const EDU_YOUTUBE_CHANNELS: EduYouTubeChannel[] = [
  {
    id: "pw-foundation",
    name: "Physics Wallah Foundation",
    category: "CBSE 9-10",
    channelId: "UCphU2bAGmw304CFAzy0Enuw",
    uploadsPlaylistId: "UUphU2bAGmw304CFAzy0Enuw",
    description: "Class 9 & 10 Science, Maths, SST & Board Marathon lectures",
    badgeColor: "#a855f7",
  },
  {
    id: "magnet-brains",
    name: "Magnet Brains",
    category: "CBSE 9-10",
    channelId: "UC3HS6gQ79jjn4xHxogw0HiA",
    uploadsPlaylistId: "UU3HS6gQ79jjn4xHxogw0HiA",
    description: "Full NCERT chapter-by-chapter explanations for CBSE",
    badgeColor: "#38bdf8",
  },
  {
    id: "dear-sir",
    name: "Dear Sir",
    category: "CBSE 9-10",
    channelId: "UCW2r2k2iM3h5sB6hF2J8qNw",
    uploadsPlaylistId: "UUW2r2k2iM3h5sB6hF2J8qNw",
    description: "Easy Maths tricks, English grammar & CBSE board tips",
    badgeColor: "#fbbf24",
  },
  {
    id: "ncert-official",
    name: "NCERT Official",
    category: "CBSE 9-10",
    channelId: "UCT0s92hGjqLX6p7qY9BBrSA",
    uploadsPlaylistId: "UUT0s92hGjqLX6p7qY9BBrSA",
    description: "Official NCERT & PM eVIDYA curriculum lessons",
    badgeColor: "#4ade80",
  },
  {
    id: "pw-jee-neet",
    name: "Physics Wallah (Alakh Pandey)",
    category: "JEE / NEET",
    channelId: "UCiGyWN6DEbnj2alu7iapuKQ",
    uploadsPlaylistId: "UUiGyWN6DEbnj2alu7iapuKQ",
    description: "JEE & NEET Physics, Chemistry, Maths & Biology",
    badgeColor: "#818cf8",
  },
  {
    id: "khan-academy",
    name: "Khan Academy",
    category: "General & Science",
    channelId: "UC4a-Gbdw7vOaccHmFo40b9g",
    uploadsPlaylistId: "UU4a-Gbdw7vOaccHmFo40b9g",
    description: "World-class Maths, Physics, Chemistry & Biology concepts",
    badgeColor: "#14b8a6",
  },
  {
    id: "3blue1brown",
    name: "3Blue1Brown",
    category: "General & Science",
    channelId: "UCYO_jab_esuFRV4b17AJtAw",
    uploadsPlaylistId: "UUYO_jab_esuFRV4b17AJtAw",
    description: "Visual mathematics, calculus & linear algebra",
    badgeColor: "#60a5fa",
  },
  {
    id: "crashcourse",
    name: "CrashCourse",
    category: "General & Science",
    channelId: "UCX6b17PVsYBQ0ip5gyeme-Q",
    uploadsPlaylistId: "UU_6b17PVsYBQ0ip5gyeme-Q".replace("UU_6", "UUX6"),
    description: "Fast-paced Science, History, Economics & World Studies",
    badgeColor: "#f472b6",
  },
  {
    id: "studyiq",
    name: "StudyIQ IAS",
    category: "UPSC / Govt",
    channelId: "UCrC8mOqJQpoB7NuIMKIS6rQ",
    uploadsPlaylistId: "UUrC8mOqJQpoB7NuIMKIS6rQ",
    description: "UPSC CSE, Current Affairs, Polity & Economy",
    badgeColor: "#fb923c",
  },
];

export function getEmbedUrlForChannel(channel: EduYouTubeChannel): string {
  return `https://www.youtube-nocookie.com/embed/videoseries?list=${encodeURIComponent(
    channel.uploadsPlaylistId
  )}&rel=0&modestbranding=1`;
}

export function isApprovedEduChannelId(channelId: string): boolean {
  return EDU_YOUTUBE_CHANNELS.some((c) => c.id === channelId || c.channelId === channelId);
}
