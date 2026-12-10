// View-model types shared by server functions and UI. No server imports here.

export interface OptionView {
  id: string;
  kind: string;
  name: string;
  pitch: string;
  costPerPerson: number;
  costIncludes: string;
  travelEffort: string;
  bestFor: string;
  watchOutFor: string;
  changeNote: string | null;
  basedOnName: string | null;
  eliminated: boolean;
}

export interface RoundView {
  id: string;
  number: number;
  deadline: string;
  closedAt: string | null;
  closeReason: string | null;
  changeSummary: string | null;
  aiSummary: string | null;
  votedCount: number;
  expectedCount: number;
  options: OptionView[];
}

export interface ResultRow {
  option: OptionView;
  approvals: number;
  stars: number;
  score: number;
  rank: number;
  organizerDecides: boolean;
  approvers: string[];
  starredBy: string[];
  vetoes: { name: string; reason: string }[];
  comments: { name: string; body: string }[];
}

export interface MyBallot {
  approvals: string[];
  starOptionId: string;
  vetoOptionId: string | null;
  vetoReason: string | null;
  comments: Record<string, string>;
  submittedAt: string;
}

export interface ChecklistItem {
  task: string;
  detail: string;
}

export interface TripInfo {
  code: string;
  title: string;
  occasion: string;
  dateStart: string | null;
  dateEnd: string | null;
  groupSize: number;
  homeCities: string;
  budgetPerPerson: number;
  hardNos: string;
  isDemo: boolean;
  lockedAt: string | null;
  finalOptionId: string | null;
  finalChecklist: ChecklistItem[] | null;
  organizerName: string;
  memberCount: number;
}

export interface TripState {
  trip: TripInfo;
  me: { id: string; name: string; isOrganizer: boolean; vetoesLeft: number; vetoesUsedInOtherRounds: number } | null;
  members: { id: string; name: string; isOrganizer: boolean }[];
  rounds: RoundView[];
  myBallot: MyBallot | null;
  voterStatus: { memberId: string; name: string; hasVoted: boolean }[] | null;
  results: Record<string, ResultRow[]>;
  finalOption: OptionView | null;
  suggestedName: string | null;
  serverNow: string;
}
