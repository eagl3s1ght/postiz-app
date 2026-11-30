import { IsBoolean, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class ForkInboxReplyDto {
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  message: string;

  @IsOptional()
  @IsString()
  recipientPsid?: string;
}

export class ForkCommentReplyDto {
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  message: string;
}

export class ForkCommentVisibilityDto {
  @IsBoolean()
  hidden: boolean;
}

export class ForkCommentLikeDto {
  @IsOptional()
  @IsBoolean()
  like?: boolean;
}
