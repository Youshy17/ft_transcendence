import { Module } from '@nestjs/common'
import { CompetitionClient } from './competition-client.service.js'

@Module({
    providers: [CompetitionClient],
    exports: [CompetitionClient],
})
export class IntegrationsModule {}
