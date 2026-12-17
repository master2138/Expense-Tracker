import { useState } from 'react'
import { db, type Person } from '../../db'
import { haptic } from '../../hooks'
import { PrimaryButton, Sheet, toast } from '../../ui'
import { inputCls, nameTaken, normName } from './helpers'
import { Field } from './parts'

/** Add a person, or rename / edit the note of one (only offered while they have no entries). */
export default function PersonForm({ people, person, onClose, onSaved }: {
  people: Person[]; person?: Person; onClose: () => void; onSaved?: (id: number) => void
}) {
  const [name, setName] = useState(person?.name ?? '')
  const [note, setNote] = useState(person?.note ?? '')
  const [touched, setTouched] = useState(false)
  const clean = normName(name)
  const error = !clean ? 'Enter a name' : nameTaken(people, clean, person?.id) ? 'Someone with this name is already in your list' : ''

  const save = async () => {
    setTouched(true)
    if (error) return
    const data = { name: clean, note: note.trim() || undefined }
    let id = person?.id
    if (id) await db.people.update(id, data)
    else id = await db.people.add(data)
    haptic()
    toast(person ? 'Saved' : `${clean} added`)
    onSaved?.(id!)
    onClose()
  }

  return (
    <Sheet title={person ? 'Edit person' : 'Add person'} onClose={onClose}
      footer={<PrimaryButton onClick={save} disabled={touched && !!error}>{person ? 'Save' : 'Add person'}</PrimaryButton>}>
      <Field id="person-name" label="Name">
        <input id="person-name" value={name} autoFocus={!person} maxLength={40} autoComplete="off" enterKeyHint="done"
          aria-invalid={touched && !!error} aria-describedby="person-name-err"
          onChange={(e) => setName(e.target.value)} onBlur={() => clean && setTouched(true)}
          onKeyDown={(e) => { if (e.key === 'Enter') void save() }}
          placeholder="e.g. Rahul" className={inputCls} />
      </Field>
      <p id="person-name-err" role="alert" className="mt-1 min-h-5 text-sm text-red">{touched ? error : ''}</p>
      <Field id="person-note" label="Note (optional)">
        <input id="person-note" value={note} maxLength={120} enterKeyHint="done"
          onChange={(e) => setNote(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }}
          placeholder="e.g. Flatmate, office friend" className={inputCls} />
      </Field>
      <div className="h-4" />
    </Sheet>
  )
}
