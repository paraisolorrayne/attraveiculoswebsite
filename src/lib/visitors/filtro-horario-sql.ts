import { sql, type RawBuilder } from 'kysely'
import { FUSO_DA_ATTRA, faixaDoRelogio, intervaloDoDia, type FiltroHorario } from './filtro-horario'

/** A condição SQL sobre `s.started_at` (alias `s` = visitor_sessions). */
export function sqlDoHorario(f: FiltroHorario | null): RawBuilder<unknown> {
	const intervalo = intervaloDoDia(f)
	if (intervalo) return sql`(s.started_at >= ${intervalo.inicio} and s.started_at < ${intervalo.fim})`
	const faixa = faixaDoRelogio(f)
	if (!faixa) return sql`true`
	const hora = sql`(s.started_at at time zone ${FUSO_DA_ATTRA})::time`
	return faixa.vira
		? sql`(${hora} >= ${faixa.de}::time or ${hora} < ${faixa.ateExclusivo}::time)`
		: sql`(${hora} >= ${faixa.de}::time and ${hora} < ${faixa.ateExclusivo}::time)`
}
