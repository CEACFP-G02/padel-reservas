/** A club as the client app sees it: `GET /clubs/public`, `clubs` of `GET /auth/me`, `POST /me/clubs/{id}`. */
export interface Club {
  id: number;
  name: string;
}
