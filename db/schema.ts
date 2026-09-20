// Intentionally empty by default.
// Add Drizzle tables here when the site actually needs a database.
// See examples/d1/db/schema.ts for an opt-in example.
import {sqliteTable,text,integer,uniqueIndex} from 'drizzle-orm/sqlite-core';
export const rooms=sqliteTable('rooms',{code:text('code').primaryKey(),state:text('state'),version:integer('version').notNull(),closed:integer('closed').notNull(),expires:integer('expires').notNull()});
export const members=sqliteTable('members',{id:text('id').primaryKey(),room:text('room').notNull().references(()=>rooms.code),seat:integer('seat').notNull(),tokenHash:text('token_hash').notNull(),seen:integer('seen').notNull()},t=>[uniqueIndex('members_room_seat').on(t.room,t.seat),uniqueIndex('members_token').on(t.tokenHash)]);
