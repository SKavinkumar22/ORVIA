import { BedDouble, Bot, BriefcaseMedical, CheckCircle2, GraduationCap, ShoppingBag, Utensils, Orbit, Wallet, Radar, Ticket, CalendarClock } from 'lucide-react'

export const destinations = [
  ['Earth Orbit', 'Near Earth', 'Watch the curve of our home planet rise below a quiet orbital window.', 'earth'],
  ['The Moon', 'Cislunar space', 'Trace the edge of the lunar horizon across a silent, cratered surface.', 'moon'],
  ['Mars', 'Inner solar system', 'Explore the rust-coloured ridges and vast plains of the red planet.', 'mars'],
  ['Europa', 'Jovian system', 'Explore the fractured ice of Jupiter’s moon and imagine the ocean beneath.', 'europa'],
  ['Saturn Orbit', 'Outer solar system', 'Imagine a sweeping view of Saturn’s rings from its orbital environment.', 'saturn'],
]

export const classes = [
  ['Orbital Suite', 'A private cabin concept with an observation window and personalized hospitality.'],
  ['Celestial Residence', 'Separate areas for rest, dining and a shared view of space.'],
  ['Private Charter', 'A dedicated cabin concept and flexible simulated itinerary for your group.'],
]

export const experiences = [
  ["Zero gravity", "Discover weightlessness through simulated microgravity activities and passenger preparation."],
  ["Spacewalk simulations", "Explore the environment outside a spacecraft through guided virtual extravehicular activities."],
  ["Earth observation", "Discover Earth’s atmosphere, illuminated cities and landscapes from simulated orbital viewpoints."],
  ["Orbital stays", "Explore life in orbit through premium cabin concepts, leisure and personalized hospitality."],
  ["Planetary exploration", "Discover lunar terrain, Martian landscapes, Europa’s icy surface and Saturn’s rings through simulated missions."],
]

export const services = [
  { name: "Mission Planning", detail: "Explore destinations, spacecraft, departure windows and mission itineraries.", Icon: Orbit },
  { name: "Accommodation", detail: "Choose from three premium cabin concepts and mission-specific stays.", Icon: BedDouble },
  { name: "Space Store", detail: "Select compatible suits, helmets, footwear and accessories within planned payload limits.", Icon: ShoppingBag },
  { name: "Training Academy", detail: "Check training availability and coordinate mission-specific preparation and assessments.", Icon: GraduationCap },
  { name: "Space Food", detail: "Personalize meals, dietary preferences and onboard hospitality.", Icon: Utensils },
  { name: "Simulated Medical Clearance", detail: "Explore fictional eligibility assessments and authorized review workflows.", Icon: BriefcaseMedical },
  { name: "Passenger Readiness", detail: "Track preparation, training, equipment and simulated clearance requirements.", Icon: CheckCircle2 },
  { name: "Intelligent Reservations", detail: "Manage planned reservations, sandbox payments and installment options.", Icon: Wallet },
  { name: "AI Concierge", detail: "Receive planned intelligent guidance tailored to your mission and preferences.", Icon: Bot },
  { name: "Mission Tracking", detail: "Follow planned orbital simulations, mission milestones and communication delays.", Icon: Radar },
  { name: "Digital Boarding", detail: "Access planned digital boarding documents and pre-departure checklists.", Icon: Ticket },
  { name: "Journey Management", detail: "Coordinate schedule changes, cancellations, simulated refunds and return journeys.", Icon: CalendarClock },
]

export const journey = [
  ["Create your account", "Set up a passenger profile once account access opens."],
  ["Explore destinations", "Compare Earth orbit, the Moon, Mars, Europa and Saturn orbit."],
  ["Select your mission", "Compare spacecraft, departure windows, itineraries and available travel classes."],
  ["Check eligibility and availability", "Review simulated eligibility, training slots and mission requirements before reserving."],
  ["Customize your journey", "Select cabin, compatible equipment, meal preferences and hospitality options."],
  ["Confirm your reservation", "Complete a simulated reservation and choose a sandbox payment arrangement."],
  ["Prepare for departure", "Complete required training and fictional medical and readiness assessments."],
  ["Access digital boarding", "Receive simulated boarding documents after satisfying readiness requirements."],
  ["Experience your mission", "Follow simulated travel milestones, destination experiences and onboard services."],
  ["Return and beyond", "Complete the return journey and explore post-mission services and travel memories."],
]

export const reasons = [
  ["Unified travel ecosystem", "Connect mission planning, commerce, training, hospitality and return travel in one platform."],
  ["Passenger-centric design", "Put individual preferences, comfort and preparation at the centre of each journey."],
  ["Intelligent automation", "Plan coordinated scheduling, mission dependencies and passenger notifications."],
  ["Destination exploration", "Discover planetary artwork, scientific references and fictional mission profiles."],
  ["Personalized luxury", "Tailor accommodation, equipment and hospitality to the selected mission."],
  ["Privacy and security", "Design around authenticated access, role-based permissions and responsible data management."],
]

export const questions = [
  { title: "What is ORVIA?", content: "ORVIA is a conceptual interplanetary travel, commerce and passenger experience ecosystem, designed as a software simulation." },
  { title: "Is ORVIA a real space travel operator?", content: "No. ORVIA does not operate spacecraft, sell actual spaceflight reservations or offer real medical certifications." },
  { title: "Which destinations can I explore?", content: "The public preview features Earth orbit, the Moon, Mars, Europa and Saturn orbit." },
  { title: "Can I explore without an account?", content: "Yes. Public destinations, experiences and services are available without signing in." },
  { title: "Can I create an account or log in now?", content: "Login and signup currently lead to informational previews. Account access will open when authentication is implemented." },
  { title: "How can I book a mission?", content: "Simulated reservations are planned for authenticated passengers, subject to mission requirements and availability." },
  { title: "What travel classes are available?", content: "ORVIA presents three accommodation concepts: Orbital Suite, Celestial Residence and Private Charter." },
  { title: "Do passengers require training?", content: "Planned missions will include training availability checks, preparation and readiness assessments." },
  { title: "Is medical clearance required?", content: "Some simulated missions will require fictional medical eligibility review. No real medical certificate is issued." },
  { title: "Can I customize my journey?", content: "Planned options include cabin selection, compatible equipment, dietary preferences and hospitality." },
  { title: "Does ORVIA accept real payments?", content: "No. Planned payment and installment flows will use a sandbox environment. The preview processes no payments." },
  { title: "What happens if a mission is postponed?", content: "The planned system will coordinate affected training, equipment, accommodation and itinerary dependencies." },
  { title: "Can I cancel or reschedule?", content: "Simulated cancellations, rescheduling and refunds are planned. See Cancellations & refunds for current policy status." },
  { title: "Can I track my spacecraft?", content: "Planned mission tracking includes orbital visualization, mission milestones and simulated communication delays." },
  { title: "How is passenger information protected?", content: "The platform is being designed around authentication, role-based access and input validation. Passenger account features are not yet live." },
  { title: "Will ORVIA have an AI concierge?", content: "An AI travel concierge is planned to assist with destination discovery and passenger journey management." },
]
