import { db, isDatabaseConfigured } from './index.ts';
import { users } from './schema.ts';

export async function getOrCreateUser(uid: string, email: string, displayName?: string) {
  if (!isDatabaseConfigured) {
    return {
      id: 0,
      uid,
      email,
      displayName: displayName || email.split('@')[0] || 'Utilizador WMS',
      wmsRole: 'GESTOR_WMS',
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  }
  try {
    const result = await db
      .insert(users)
      .values({
        uid,
        email,
        displayName: displayName || email.split('@')[0] || 'Utilizador WMS',
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          updatedAt: new Date(),
        },
      })
      .returning();
    return result[0];
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Falha ao sincronizar utilizador na base de dados.', { cause: error });
  }
}
