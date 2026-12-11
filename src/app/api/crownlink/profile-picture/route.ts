import {
  GET as getPicture,
  POST as uploadPicture
} from "../profile/battle-picture/route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = getPicture;
export const POST = uploadPicture;
