/** A club as the owner sees it (`GET /clubs`): every club, active or not. */
export interface Club {
  id: number;
  name: string;
  active: boolean;
}

export interface CreateClubRequest {
  name: string;
}

/** PATCH: only the fields that change. */
export interface UpdateClubRequest {
  name?: string;
  active?: boolean;
}
