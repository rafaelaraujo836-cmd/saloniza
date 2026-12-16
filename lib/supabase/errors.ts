export function supabaseErrorMessage(error: { message?: string; code?: string } | null) {
  const message = error?.message || "Erro inesperado"
  const code = error?.code || ""

  if (
    code === "42P01" ||
    /relation|schema cache|Could not find the table/i.test(message)
  ) {
    return "O banco ainda não tem as tabelas do salão. No Supabase, abra o SQL Editor e execute o arquivo supabase/migrations/20261117214500_salon_platform.sql."
  }

  if (code === "23505") {
    return "Esse CPF já está cadastrado neste salão."
  }

  if (code === "42501" || /permission denied/i.test(message)) {
    return "Sua sessão acabou. Entre novamente para salvar."
  }

  if (/row-level security/i.test(message)) {
    return "Sem permissão para gravar esses dados. Execute o SQL de políticas no Supabase."
  }

  if (/bucket not found|salon-media/i.test(message)) {
    return "O espaço de fotos ainda não existe. Execute o SQL de migração no Supabase."
  }

  return message
}
