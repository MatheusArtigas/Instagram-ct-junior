import { Module } from '@nestjs/common';
import { RegistrationRepository } from '../application/repositories/registration-repository.js';
import { LoginRepository } from '../application/repositories/login-repository.js';
import { RegisterUser } from '../application/use-cases/register-user.js';
import { Login } from '../application/use-cases/login.js';
import { CryptographyModule } from './cryptography/cryptography-module.js';
import { PostgresRegistrationRepository } from './database/postgres-registration-repository.js';
import { RegisterUserController } from './http/register-user-controller.js';
import { LoginController } from './http/login-controller.js';
import { JwtAuthGuard } from './http/jwt-auth-guard.js';
import { CommentController } from './http/comment-controller.js';
import { CommentRepository } from '../application/repositories/comment-repository.js';
import { CreateComment } from '../application/use-cases/create-comment.js';
import { DeleteComment } from '../application/use-cases/delete-comment.js';
import { ListComments } from '../application/use-cases/list-comments.js';
import { PostRepository } from '../application/repositories/post-repository.js';
import { ProfileAvatarRepository } from '../application/repositories/profile-avatar-repository.js';
import { ProfileDiscoveryRepository } from '../application/repositories/profile-discovery-repository.js';
import { ProfileRepository } from '../application/repositories/profile-repository.js';
import { ImageStorage } from '../application/storage/image-storage.js';
import { ImageUploadRepository } from '../application/storage/image-upload-repository.js';
import { StoreImage } from '../application/storage/store-image.js';
import { CreatePost } from '../application/use-cases/create-post.js';
import { DeletePost } from '../application/use-cases/delete-post.js';
import { EditPost } from '../application/use-cases/edit-post.js';
import { ListPosts } from '../application/use-cases/list-posts.js';
import { UpdateProfileAvatar } from '../application/use-cases/update-profile-avatar.js';
import { UpdateProfile } from '../application/use-cases/update-profile.js';
import { SearchProfiles } from '../application/use-cases/search-profiles.js';
import { GetUserInfo } from '../application/use-cases/get-user-info.js';
import { PostgresSocialRepository } from './database/postgres-social-repository.js';
import { ImageCleanupQueue } from './database/image-cleanup-queue.js';
import { ImageCleanupWorker } from './storage/image-cleanup-worker.js';
import { PostController } from './http/post-controller.js';
import { ProfileDiscoveryController } from './http/profile-discovery-controller.js';
import { UpdateProfileController } from './http/update-profile-controller.js';
import { UserInfoController } from './http/user-info-controller.js';
import { createImageStorage } from './storage/r2-image-storage.js';

@Module({
  imports: [CryptographyModule],
  controllers: [
    RegisterUserController,
    LoginController,
    CommentController,
    PostController,
    UpdateProfileController,
    ProfileDiscoveryController,
    UserInfoController,
  ],
  providers: [
    RegisterUser,
    Login,
    JwtAuthGuard,
    PostgresRegistrationRepository,
    PostgresSocialRepository,
    { provide: ImageCleanupQueue, useExisting: PostgresSocialRepository },
    { provide: ImageUploadRepository, useExisting: PostgresSocialRepository },
    ImageCleanupWorker,
    { provide: PostRepository, useExisting: PostgresSocialRepository },
    { provide: CommentRepository, useExisting: PostgresSocialRepository },
    { provide: ProfileAvatarRepository, useExisting: PostgresSocialRepository },
    {
      provide: ProfileDiscoveryRepository,
      useExisting: PostgresSocialRepository,
    },
    { provide: ProfileRepository, useExisting: PostgresSocialRepository },
    { provide: ImageStorage, useFactory: () => createImageStorage(process.env) },
    StoreImage,
    CreatePost,
    CreateComment,
    DeleteComment,
    ListComments,
    DeletePost,
    EditPost,
    ListPosts,
    UpdateProfileAvatar,
    UpdateProfile,
    SearchProfiles,
    GetUserInfo,
    { provide: LoginRepository, useExisting: PostgresRegistrationRepository },
    {
      provide: RegistrationRepository,
      useExisting: PostgresRegistrationRepository,
    },
  ],
})
export class AppModule {}
