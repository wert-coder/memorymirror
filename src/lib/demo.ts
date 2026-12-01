import { getDB } from '@/lib/db'
import { memoryPersonIds } from '@/lib/memories'
import { saveSettings } from '@/lib/settings'
import { uid } from '@/lib/utils'
import type { Memory, Person } from '@/types'

const HOUR = 60 * 60 * 1000
const DAY = 24 * HOUR

interface DemoResult {
  seeded: boolean
  people: number
  memories: number
}

function person(
  name: string,
  relationship: string,
  notes: string,
  lastSeenAgo: number,
  encounterCount: number,
): Person {
  const now = Date.now()
  return {
    id: uid(),
    name,
    relationship,
    notes,
    lastSeenAt: now - lastSeenAgo,
    encounterCount,
    createdAt: now - 420 * DAY,
    updatedAt: now - lastSeenAgo,
    isDemo: true,
  }
}

interface MemorySpec {
  personId?: string
  type: Memory['type']
  title: string
  summary: string
  transcript?: string
  highlights?: string[]
  followUps?: string[]
  tags?: string[]
  createdAt: number
}

/** A small, thoughtfully written library that shows what the app feels like. */
export async function seedDemoData(): Promise<DemoResult> {
  const db = await getDB()
  if (await hasDemoContent()) {
    return { seeded: false, people: 0, memories: 0 }
  }

  const now = Date.now()
  const margaret = person(
    'Margaret Chen',
    'Mum',
    'Loves strong tea with two sugars. Keeps a photo of Dad by the kitchen window. Her knee is stiff on cold mornings.',
    3 * HOUR,
    26,
  )
  const james = person(
    'James Whitfield',
    'Friend',
    'Old friend from the choir. Retired last spring and learning watercolours. Always orders the lemon cake.',
    28 * HOUR,
    12,
  )
  const aisha = person(
    'Aisha Patel',
    'Carer',
    'Visits Tuesday and Friday mornings. Uses the yellow folder for medication notes. A gentle, steady sense of humour.',
    3 * DAY,
    31,
  )
  const tomoko = person(
    'Tomoko Sato',
    'Neighbour',
    'Lives at number 14. Grows tomatoes and shares them every August. Can hear the piano through the wall.',
    6 * DAY,
    8,
  )

  const specs: MemorySpec[] = [
    {
      personId: margaret.id,
      type: 'conversation',
      title: 'Tea, and the photo by the window',
      summary:
        'Margaret spoke about the garden waking up and the photograph of Dad she keeps by the kitchen sink. She asked about your week and seemed a little tired, but glad of the company.',
      transcript:
        'We had tea in the kitchen. Mum said the roses had come through the frost after all, and that she was quietly proud of them. She pointed at the photo of Dad by the window and said the morning light lands on it just right. She asked how your week had been, and whether you were eating properly. She seemed tired, but she laughed when you said the tea was too strong.',
      highlights: [
        "She keeps Dad's photo by the kitchen window, where the morning light lands.",
        'The roses came through the frost — she is quietly proud of that.',
      ],
      followUps: ['Bring the secateurs next time', 'Ask how her knee is on cold mornings'],
      tags: ['garden', 'mum'],
      createdAt: now - 2.5 * HOUR,
    },
    {
      personId: aisha.id,
      type: 'note',
      title: 'The medication review moved to the 14th',
      summary:
        'Aisha explained that the medication review has moved to the 14th. The updated list is in the yellow folder, along with the questions to ask about the new tablets.',
      followUps: ['Call the clinic to confirm the 14th'],
      tags: ['health'],
      createdAt: now - 26 * HOUR,
    },
    {
      personId: james.id,
      type: 'conversation',
      title: 'A slow walk along the harbour',
      summary:
        'James and you walked to the harbour in the late afternoon. He talked about his first watercolour class and how strange it feels to be a beginner again. He insisted on buying two lemon cakes.',
      transcript:
        'Met James by the harbour. He has started a watercolour class on Thursdays and says he is the worst in the room, which he finds oddly freeing. He remembered the name of the choir piece you both loved — the one that always caught him out on the high note. We had lemon cake at the little place by the boats. He would not let me pay.',
      highlights: [
        'He said being a beginner again was humbling, but good for him.',
        'He remembered the name of the choir piece you both loved.',
      ],
      followUps: ['Ask to see his first watercolour', 'Send him the choir recording'],
      tags: ['friendship', 'music'],
      createdAt: now - 2 * DAY - 4 * HOUR,
    },
    {
      personId: margaret.id,
      type: 'note',
      title: 'The blue mug is hers',
      summary:
        'Margaret prefers the blue mug, the one with the small chip on the rim. She says tea tastes better in it.',
      tags: ['home'],
      createdAt: now - 3 * DAY - 8 * HOUR,
    },
    {
      personId: tomoko.id,
      type: 'note',
      title: 'Tomatoes from number 14',
      summary:
        'Tomoko brought over a bag of tomatoes from her garden and asked whether you still play the piano. She can hear it through the wall and misses it.',
      followUps: ['Play something next Sunday afternoon'],
      tags: ['neighbour', 'garden'],
      createdAt: now - 5 * DAY,
    },
    {
      type: 'observation',
      title: 'The song in the bakery',
      summary:
        'A song came on in the bakery that felt like a Sunday from years ago. You could not place the name, but the feeling stayed all afternoon.',
      tags: ['music'],
      createdAt: now - 8 * DAY,
    },
    {
      personId: aisha.id,
      type: 'conversation',
      title: 'A calmer morning routine',
      summary:
        'Aisha suggested keeping the pills beside the kettle and the yellow folder on the hall table. The mornings have felt calmer since. She also asked about the dizziness and said to note down any more episodes.',
      transcript:
        'Aisha came on Tuesday. We moved the pills next to the kettle and put the yellow folder on the hall table, so it is the last thing I see on my way out. She asked about the dizziness — none since last week. She said to write down the time if it happens again. She laughed at the state of the kitchen and helped wash up before she left.',
      highlights: ['Pills by the kettle, folder on the hall table.'],
      followUps: ['Write down any dizziness this week', 'Show Aisha the folder on Friday'],
      tags: ['health', 'routine'],
      createdAt: now - 11 * DAY,
    },
    {
      personId: james.id,
      type: 'note',
      title: 'Lemon cake, no fork',
      summary:
        'James eats lemon cake with his hands, apparently. He says forks get in the way of the important things.',
      tags: ['friendship'],
      createdAt: now - 16 * DAY,
    },
  ]

  const memories: Memory[] = specs.map((spec) => ({
    id: uid(),
    personIds: spec.personId ? [spec.personId] : [],
    personId: spec.personId,
    type: spec.type,
    title: spec.title,
    summary: spec.summary,
    transcript: spec.transcript,
    highlights: spec.highlights ?? [],
    followUps: spec.followUps ?? [],
    tags: spec.tags ?? [],
    createdAt: spec.createdAt,
    updatedAt: spec.createdAt,
    isDemo: true,
  }))

  const tx = db.transaction(['people', 'memories'], 'readwrite')
  for (const item of [margaret, james, aisha, tomoko]) {
    void tx.objectStore('people').put(item)
  }
  for (const memory of memories) void tx.objectStore('memories').put(memory)
  await tx.done

  await saveSettings({ onboarded: true })
  return { seeded: true, people: 4, memories: memories.length }
}

export async function hasDemoContent(): Promise<boolean> {
  const db = await getDB()
  const people = await db.getAll('people')
  if (people.some((person) => person.isDemo)) return true
  const memories = await db.getAll('memories')
  return memories.some((memory) => memory.isDemo)
}

export async function clearDemoContent(): Promise<void> {
  const db = await getDB()
  const tx = db.transaction(['people', 'faces', 'memories'], 'readwrite')
  const people = await tx.objectStore('people').getAll()
  const demoPeople = people.filter((person) => person.isDemo)
  const demoIds = new Set(demoPeople.map((person) => person.id))

  const faces = await tx.objectStore('faces').getAll()
  for (const face of faces) {
    if (demoIds.has(face.personId)) void tx.objectStore('faces').delete(face.id)
  }

  const memories = await tx.objectStore('memories').getAll()
  for (const memory of memories) {
    if (memory.isDemo) {
      void tx.objectStore('memories').delete(memory.id)
      continue
    }
    const linked = memoryPersonIds(memory)
    const remaining = linked.filter((personId) => !demoIds.has(personId))
    if (remaining.length !== linked.length) {
      void tx.objectStore('memories').put({
        ...memory,
        personIds: remaining,
        personId: remaining[0],
        updatedAt: Date.now(),
      })
    }
  }

  for (const person of demoPeople) void tx.objectStore('people').delete(person.id)
  await tx.done
}
