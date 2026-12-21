import { describe, expect, it } from 'vitest'
import { developerTemplate } from '@/testing/fixtures'
import {
  fromJsonResume,
  parseJsonResume,
  positionsFromJsonResume,
  projectsFromJsonResume,
  projectsToJsonResume,
  positionsToJsonResume,
  studiesFromJsonResume,
  studiesToJsonResume,
} from './jsonResume'

const sample = {
  basics: {
    name: 'Richard Hendriks',
    label: 'Programmer',
    summary: 'Richard hails from Tulsa.',
    url: 'https://richardhendricks.com',
    profiles: [{ network: 'GitHub', url: 'https://github.com/richardhendricks' }],
  },
  work: [{ name: 'Pied Piper', position: 'CEO', startDate: '2013-12-01', endDate: '2014-12-01', summary: 'Build a compression company.' }],
  education: [{ institution: 'University of Oklahoma', studyType: 'Bachelor', area: 'Information Technology', startDate: '2011-06-01', endDate: '2014-01-01' }],
  skills: [{ name: 'Web Development', keywords: ['HTML', 'CSS', 'JavaScript'] }],
  projects: [{ name: 'Pied Piper', description: 'Middle-out compression', url: 'https://piedpiper.com' }],
}

describe('JSON Resume mapper', () => {
  it('maps the official sample shape into portfolio form values', () => {
    const doc = parseJsonResume(JSON.stringify(sample))
    expect(fromJsonResume(doc, developerTemplate)).toEqual({
      name: 'Richard Hendriks',
      headline: 'Programmer',
      bio: 'Richard hails from Tulsa.',
      skills: 'Web Development, HTML, CSS, JavaScript',
      links: 'https://richardhendricks.com, https://github.com/richardhendricks',
      sections: {
        projects: 'Pied Piper — Middle-out compression — https://piedpiper.com',
        work_history: 'Pied Piper — CEO — 2013-12-01 — 2014-12-01 — Build a compression company.',
      },
    })
  })

  it('returns precise parse errors and rejects wrong types', () => {
    expect(() => parseJsonResume('{oops')).toThrow('not valid JSON')
    expect(() => parseJsonResume('{"basics": null}')).toThrow('Missing "basics" object')
    expect(() => parseJsonResume('{"basics":{"name":42}}')).toThrow('basics.name must be a string')
    expect(() => parseJsonResume('{"basics":{},"work":{}}')).toThrow('"work" must be an array')
  })

  it('maps label and summary but does not require them', () => {
    expect(fromJsonResume({ basics: { name: 'Jane' } }, developerTemplate)).toMatchObject({
      name: 'Jane', headline: '', bio: '', skills: '', links: '', sections: {},
    })
  })
})

describe('structured experience and education', () => {
  const work = [
    { name: 'Pied Piper', position: 'CEO', url: 'https://piedpiper.com', startDate: '2013-12', endDate: '2014-12', summary: 'Build a compression company.' },
    { name: 'Hooli', position: 'Engineer', startDate: '2015' },
  ]
  const education = [
    { institution: 'University of Oklahoma', studyType: 'Bachelor', area: 'Information Technology', startDate: '2011', endDate: '2014-05', url: 'https://ou.edu' },
  ]

  it('maps JSON Resume work into Positions and back without loss', () => {
    const positions = positionsFromJsonResume(work)
    expect(positions).toEqual([
      { company: 'Pied Piper', title: 'CEO', url: 'https://piedpiper.com', startDate: '2013-12', endDate: '2014-12', summary: 'Build a compression company.' },
      { company: 'Hooli', title: 'Engineer', startDate: '2015' },
    ])
    expect(positionsToJsonResume(positions)).toEqual(work)
  })

  it('maps JSON Resume education into Studies and back without loss', () => {
    const studies = studiesFromJsonResume(education)
    expect(studies[0]).toEqual(education[0])
    expect(studiesToJsonResume(studies)).toEqual(education)
  })

  it('keeps a missing end date absent so the role reads as current', () => {
    const [current] = positionsToJsonResume(positionsFromJsonResume([{ name: 'Hooli', startDate: '2015' }]))
    expect(current).not.toHaveProperty('endDate')
  })

  it('ignores non-array and non-object entries', () => {
    expect(positionsFromJsonResume({ name: 'nope' })).toEqual([])
    expect(studiesFromJsonResume(undefined)).toEqual([])
    expect(positionsFromJsonResume([null, 'x', { name: 'Hooli' }])).toEqual([{ company: 'Hooli', title: '', startDate: '' }])
  })
})

describe('structured projects', () => {
  const projects = [
    {
      name: 'Pied Piper',
      description: 'Middle-out compression',
      roles: ['Lead'],
      keywords: ['Rust', 'WebAssembly'],
      startDate: '2013-12',
      endDate: '2014-12',
      url: 'https://github.com/piedpiper/compression',
    },
    { name: 'Hooli Search', description: 'Search index', startDate: '2016' },
  ]

  it('maps JSON Resume projects into structured projects and back without loss', () => {
    const structured = projectsFromJsonResume(projects)
    expect(structured).toEqual([
      {
        title: 'Pied Piper',
        role: 'Lead',
        period: { start: '2013-12', end: '2014-12' },
        summary: 'Middle-out compression',
        tech: ['Rust', 'WebAssembly'],
        links: [{ kind: 'github', url: 'https://github.com/piedpiper/compression', label: 'Pied Piper' }],
      },
      { title: 'Hooli Search', summary: 'Search index', tech: [], links: [], period: { start: '2016' } },
    ])
    expect(projectsToJsonResume(structured)).toEqual([
      projects[0],
      { name: 'Hooli Search', description: 'Search index', startDate: '2016' },
    ])
  })

  it('keeps an ongoing project open-ended and ignores non-array input', () => {
    const [ongoing] = projectsToJsonResume(projectsFromJsonResume([{ name: 'Open', startDate: '2020' }]))
    expect(ongoing).not.toHaveProperty('endDate')
    expect(projectsFromJsonResume({ name: 'nope' })).toEqual([])
  })
})
