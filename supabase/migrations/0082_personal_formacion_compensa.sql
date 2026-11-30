-- PERSONAL, AL DÍA CON LA VIEJA (30/11): motivos de falta «Formación» (cursos: PEMP, carretilla…; antes se apuntaban como baja) y
-- «Compensa horas de la bolsa» (la vieja ya los tenía; sin ellos la copia semanal falla con los días de formación de la vieja).
-- Un día de formación o de permiso no resta de la bolsa de horas (decidido por Cristian); «compensa» sí (es lo que se gasta de la bolsa).
-- Lo cuenta la app. Las faltas pasan también a nucleo.ausencias (el reparto de Limpieza las ve), así que allí también se admiten.

alter table personal.horas_dia drop constraint horas_dia_falta_check;
alter table personal.horas_dia add constraint horas_dia_falta_check
  check (falta is null or falta in ('baja', 'vacaciones', 'permiso', 'formacion', 'compensa', 'otro'));
alter table nucleo.ausencias drop constraint ausencias_motivo_check;
alter table nucleo.ausencias add constraint ausencias_motivo_check
  check (motivo in ('vacaciones', 'baja', 'permiso', 'formacion', 'compensa', 'otro', 'festivo'));
