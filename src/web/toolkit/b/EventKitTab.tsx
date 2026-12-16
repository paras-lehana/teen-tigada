/**
 * The Event kit tab: the ready-to-send words for the planned event.
 *
 * Responsibility: three optional fields (the event's name, the host and the place) that re-run
 * core's buildEventKit as the reader types, then the kit's parts as disclosures, so a phone shows
 * a short list: the WhatsApp invite, the poster, the sponsor email and tiers (one line instead for
 * a private event), the volunteers and the registration form. Boundary: every word of the kit is
 * core's (tools/event-kit.ts); nothing is sent from here.
 */
import { type ChangeEvent, type ReactElement, useId, useMemo, useState } from 'react';
import { buildEventKit } from '../../../core/tools/event-kit.js';
import { Field } from '../../components/Field.js';
import { GuestQrSection } from '../../live/GuestQrSection.js';
import type { ToolTabProps } from '../types.js';
import { InvitePart, SponsorPart } from './KitMessages.js';
import { PosterPart } from './KitPoster.js';
import { CrewPart, RegistrationPart } from './KitTeam.js';

/** Core cleans and caps each option at 60 characters; the field stops the reader there too. */
const KIT_OPTION_MAX_CHARS = 60;

interface KitOptionProps {
  readonly label: string;
  readonly hint: string;
  readonly value: string;
  readonly onChange: (value: string) => void;
}

function KitOption({ label, hint, value, onChange }: KitOptionProps): ReactElement {
  const id = useId();
  return (
    <Field id={id} label={label} hint={hint}>
      {(control) => (
        <input
          {...control}
          type="text"
          value={value}
          maxLength={KIT_OPTION_MAX_CHARS}
          onChange={(change: ChangeEvent<HTMLInputElement>) => {
            onChange(change.target.value);
          }}
        />
      )}
    </Field>
  );
}

export function EventKitTab({ result, onNotice }: ToolTabProps): ReactElement {
  const { event, plan, today } = result;
  const [name, setName] = useState('');
  const [host, setHost] = useState('');
  const [place, setPlace] = useState('');
  const kit = useMemo(
    () => buildEventKit(event, plan, { name, host, place, today }),
    [event, plan, name, host, place, today],
  );
  return (
    <div className="kit stack">
      <p>
        Everything below is written from your plan. Add a name, a host or a place and every part
        updates; anything the plan does not know stays in [square brackets] for you to fill.
      </p>
      <fieldset className="kit__options">
        <legend>Make it yours (optional)</legend>
        <KitOption
          label="Event name"
          hint="For example, Techno Utsav 2027"
          value={name}
          onChange={setName}
        />
        <KitOption label="Host" hint="Your name or your group's" value={host} onChange={setHost} />
        <KitOption
          label="Place"
          hint="The venue's name and area"
          value={place}
          onChange={setPlace}
        />
      </fieldset>
      <div className="kit__parts">
        <InvitePart kit={kit} onNotice={onNotice} />
        <PosterPart poster={kit.poster} onNotice={onNotice} />
        <SponsorPart kit={kit} onNotice={onNotice} />
        <CrewPart volunteers={kit.volunteers} />
        <RegistrationPart registration={kit.registration} onNotice={onNotice} />
      </div>
      <GuestQrSection result={result} name={name} onNotice={onNotice} />
    </div>
  );
}
