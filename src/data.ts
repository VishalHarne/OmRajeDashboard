export type GrievanceStatus = "Received" | "Under review" | "In progress" | "Resolved" | "Closed";
export type CandidateStatus = "Submitted" | "Screening" | "Shortlisted" | "Interview scheduled";
export type Grievance = { id: string; name: string; phone: string; email: string; topic: string; town: string; date: string; status: GrievanceStatus; message: string; notes: string[] };
export type Candidate = { id: string; personId: string; name: string; phone: string; email: string; town: string; role: string; date: string; status: CandidateStatus; resume: boolean };
export type Day = { date: string; visitors: number; visits: number; newVisitors: number; whatsapp: number; social: number; pages: number[] };

export const pages = ["Home", "About Om Raje", "Career Opportunities", "Citizen Support", "Initiatives", "Contact"];
export const towns = ["Dharashiv", "Tuljapur", "Pune", "Solapur", "Latur", "Umarga"];
const names = ["Aarav Patil", "Priya Jadhav", "Rohan Deshmukh", "Sneha Shinde", "Aditya Pawar", "Kavita More", "Sagar Gaikwad", "Pooja Kulkarni", "Rahul Chavan", "Anjali Kale", "Vishal Mane", "Neha Kadam", "Sanket Bhosale", "Meera Jagtap", "Amol Kendre", "Asha Pawar", "Pratik Jadhav", "Shreya Patil", "Nikhil More", "Rutuja Shinde", "Akash Pawar", "Sonal Patil", "Kiran Jadhav", "Manisha Kale", "Ajay Shinde", "Pallavi More", "Siddharth Mane", "Komal Patil", "Ravindra Kale", "Vaishnavi Pawar"];
const topics = ["Roads & infrastructure", "Water & agriculture", "Public services", "Employment", "Other"];
const statuses: GrievanceStatus[] = ["Received", "Under review", "In progress", "Resolved", "Closed"];
const candidateStatuses: CandidateStatus[] = ["Submitted", "Screening", "Shortlisted", "Interview scheduled"];

export function todayIST() { return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date()); }
export function addDays(date: string, days: number) { const d = new Date(`${date}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10); }
export const today = todayIST();
export const days: Day[] = Array.from({ length: 366 }, (_, i) => {
  const date = addDays(today, i - 365);
  const visitors = 105 + ((i * 37 + i * i * 7) % 95);
  return { date, visitors, visits: Math.round(visitors * 1.28), newVisitors: Math.round(visitors * .72), whatsapp: 8 + i % 13, social: 10 + i % 16, pages: [1.32, .42, .65, .56, .34, .23].map((n, j) => Math.round(visitors * n * (0.9 + ((i + j) % 5) / 20))) };
});
export const grievances: Grievance[] = Array.from({ length: 20 }, (_, i) => ({
  id: `GRV-${String(1041 - i).padStart(4, "0")}`, name: names[i], phone: `+91 98${String(20000000 + i * 13471).slice(0, 8)}`, email: `citizen${i + 1}@example.com`,
  topic: topics[i % topics.length], town: towns[i % towns.length], date: addDays(today, -Math.floor(i / 2)), status: statuses[(i * 3 + Math.floor(i / 5)) % statuses.length],
  message: `I would like to bring a ${topics[i % topics.length].toLowerCase()} concern in ${towns[i % towns.length]} to the team's attention. Please look into this request and let me know about the next steps.`, notes: []
}));
export const candidates: Candidate[] = Array.from({ length: 30 }, (_, i) => ({
  id: `APP-${String(2086 - i).padStart(4, "0")}`, personId: `PER-${String(3001 + i)}`, name: names[i], phone: `+91 97${String(10000000 + i * 18371).slice(0, 8)}`,
  email: `candidate${i + 1}@example.com`, town: towns[i % towns.length], role: i % 5 === 0 ? "Employer" : "Job seeker", date: addDays(today, -Math.floor(i / 2)),
  status: candidateStatuses[i % candidateStatuses.length], resume: i % 4 !== 0
}));
export const formatNumber = (n: number) => new Intl.NumberFormat("en-IN").format(n);
export const formatDate = (date: string) => new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${date}T12:00:00Z`));
