CREATE TABLE "upload_chunks" (
	"upload_id" text NOT NULL,
	"index" integer NOT NULL,
	"data" text NOT NULL,
	CONSTRAINT "upload_chunks_upload_id_index_pk" PRIMARY KEY("upload_id","index")
);
--> statement-breakpoint
CREATE TABLE "uploads" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"filename" text NOT NULL,
	"content_type" text NOT NULL,
	"size" integer NOT NULL,
	"fields" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"replace_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "upload_chunks" ADD CONSTRAINT "upload_chunks_upload_id_uploads_id_fk" FOREIGN KEY ("upload_id") REFERENCES "public"."uploads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "uploads" ADD CONSTRAINT "uploads_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "uploads_created_at" ON "uploads" USING btree ("created_at");--> statement-breakpoint
-- Logo e imagen para compartir como elementos de la biblioteca (se sustituyen desde el panel).
INSERT INTO "media" ("id", "kind", "path", "content_type", "width", "height", "alt", "variants") VALUES
  ('logo', 'image', '/img/logo-1080.webp', 'image/webp', 1080, 1080, '{"es":"A-49"}'::jsonb, '[{"path":"/img/logo-600.webp","width":600,"height":600},{"path":"/img/logo-1080.webp","width":1080,"height":1080}]'::jsonb),
  ('imagen-compartir', 'image', '/og-image.jpg', 'image/jpeg', 1200, 630, '{"es":"A-49, rock alternativo, funk y punk desde Sevilla"}'::jsonb, NULL)
ON CONFLICT ("id") DO NOTHING;
