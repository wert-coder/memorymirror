import { DEFAULT_SETTINGS } from '@/lib/constants'
import { getDB } from '@/lib/db'
import { memoryPersonIds } from '@/lib/memories'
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

  const now = Date.now()
  const demoA = person(
    'Demo-A',
    'Mum',
    'Loves strong tea with two sugars. Keeps a photo of Dad by the kitchen window. She likes the window open, even on cold mornings.',
    3 * HOUR,
    26,
  )
  const demoB = person(
    'Demo-B',
    'Friend',
    'Old friend from the choir. Retired last spring and learning watercolours. Always orders the lemon cake.',
    28 * HOUR,
    12,
  )
  const demoC = person(
    'Demo-C',
    'Carer',
    'Visits Tuesday and Friday mornings. Uses the yellow folder for appointment notes. A gentle, steady sense of humour.',
    3 * DAY,
    31,
  )
  const demoD = person(
    'Demo-D',
    'Neighbour',
    'Lives next door. Grows tomatoes and shares them every August. Can hear the piano through the wall.',
    6 * DAY,
    8,
  )

  const specs: MemorySpec[] = [
    {
      personId: demoA.id,
      type: 'conversation',
      title: 'Tea, and the photo by the window',
      summary:
        'Mum spoke about the garden waking up and the photograph of Dad she keeps by the kitchen sink. She asked about your week and seemed a little tired, but glad of the company.',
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
      personId: demoC.id,
      type: 'note',
      title: 'The library visit moved to the 14th',
      summary:
        'The carer explained that the library visit has moved to the 14th. The updated list of books is in the yellow folder, along with the questions for the librarian.',
      followUps: ['Call the library to confirm the 14th'],
      tags: ['books'],
      createdAt: now - 26 * HOUR,
    },
    {
      personId: demoB.id,
      type: 'conversation',
      title: 'A slow walk along the harbour',
      summary:
        'Your friend and you walked to the harbour in the late afternoon. He talked about his first watercolour class and how strange it feels to be a beginner again. He insisted on buying two lemon cakes.',
      transcript:
        'Met your friend by the harbour. He has started a watercolour class on Thursdays and says he is the worst in the room, which he finds oddly freeing. He remembered the name of the choir piece you both loved — the one that always caught him out on the high note. We had lemon cake at the little place by the boats. He would not let me pay.',
      highlights: [
        'He said being a beginner again was humbling, but good for him.',
        'He remembered the name of the choir piece you both loved.',
      ],
      followUps: ['Ask to see his first watercolour', 'Send him the choir recording'],
      tags: ['friendship', 'music'],
      createdAt: now - 2 * DAY - 4 * HOUR,
    },
    {
      personId: demoA.id,
      type: 'note',
      title: 'The blue mug is hers',
      summary:
        'Mum prefers the blue mug, the one with the small chip on the rim. She says tea tastes better in it.',
      tags: ['home'],
      createdAt: now - 3 * DAY - 8 * HOUR,
    },
    {
      personId: demoD.id,
      type: 'note',
      title: 'Tomatoes from next door',
      summary:
        'The neighbour brought over a bag of tomatoes from her garden and asked whether you still play the piano. She can hear it through the wall and misses it.',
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
      personId: demoC.id,
      type: 'conversation',
      title: 'A calmer morning routine',
      summary:
        'The carer suggested keeping the shopping list beside the kettle and the yellow folder on the hall table. The mornings have felt calmer since. She also asked about the new bus route and said to note down the times.',
      transcript:
        'The carer came on Tuesday. We moved the shopping list next to the kettle and put the yellow folder on the hall table, so it is the last thing I see on my way out. She asked about the new bus route — the times are much easier. She said to write them down if they change again. She laughed at the state of the kitchen and helped wash up before she left.',
      highlights: ['Pills by the kettle, folder on the hall table.'],
      followUps: ['Note the bus times this week', 'Show the carer the folder on Friday'],
      tags: ['routine'],
      createdAt: now - 11 * DAY,
    },
    {
      personId: demoB.id,
      type: 'note',
      title: 'Lemon cake, no fork',
      summary:
        'Your friend eats lemon cake with his hands, apparently. He says forks get in the way of the important things.',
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

  const tx = db.transaction(['people', 'memories', 'settings'], 'readwrite')
  // The check lives inside the write transaction: two tabs that both read
  // "no demo yet" before writing would otherwise seed the library twice.
  const [existingPeople, existingMemories] = await Promise.all([
    tx.objectStore('people').getAll(),
    tx.objectStore('memories').getAll(),
  ])
  if (
    existingPeople.some((item) => item.isDemo) ||
    existingMemories.some((item) => item.isDemo)
  ) {
    await tx.done
    return { seeded: false, people: 0, memories: 0 }
  }

  for (const item of [demoA, demoB, demoC, demoD]) {
    void tx.objectStore('people').put(item)
  }
  for (const memory of memories) void tx.objectStore('memories').put(memory)

  const settings = (await tx.objectStore('settings').get('app')) ?? {
    id: 'app' as const,
    ...DEFAULT_SETTINGS,
    createdAt: now,
    updatedAt: now,
  }
  await tx.objectStore('settings').put({ ...settings, onboarded: true, updatedAt: now })
  await tx.done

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
