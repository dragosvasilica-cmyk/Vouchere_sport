import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { AffiliateSelfRegisterDto } from './dto/affiliate-self-register.dto';
import { ListAffiliatesBySportDto } from './dto/list-affiliates-by-sport.dto';
import { ListPublicDirectoryDto } from './dto/list-public-directory.dto';
import { ListS2StreetsDto } from './dto/list-s2-streets.dto';
import { ListSchoolClassesDto } from './dto/list-school-classes.dto';
import { SelfRegisterDto } from './dto/self-register.dto';
import { OnboardingService } from './onboarding.service';

@Controller('onboarding/public')
export class OnboardingPublicController {
  constructor(private readonly onboardingService: OnboardingService) {}

  @Post('self-register')
  selfRegister(@Body() dto: SelfRegisterDto) {
    return this.onboardingService.selfRegister(dto);
  }

  @Post('affiliate-self-register')
  affiliateSelfRegister(@Body() dto: AffiliateSelfRegisterDto) {
    return this.onboardingService.affiliateSelfRegister(dto);
  }

  @Get('schools')
  listSchools(@Query() query: ListPublicDirectoryDto) {
    return this.onboardingService.listPublicSchools(query);
  }

  @Get('affiliate-legal-forms')
  listAffiliateLegalForms() {
    return this.onboardingService.listPublicAffiliateLegalForms();
  }

  @Get('affiliate-banks')
  listAffiliateBanks(@Query() query: ListPublicDirectoryDto) {
    return this.onboardingService.listPublicAffiliateBanks(query);
  }

  @Get('affiliates')
  listAffiliates(@Query() query: ListPublicDirectoryDto) {
    return this.onboardingService.listPublicAffiliates(query);
  }

  @Get('s2-streets')
  listS2Streets(@Query() query: ListS2StreetsDto) {
    return this.onboardingService.listPublicS2Streets(query);
  }

  @Get('school-classes')
  listSchoolClasses(@Query() query: ListSchoolClassesDto) {
    return this.onboardingService.listPublicSchoolClasses(query);
  }

  @Get('sport-branches')
  listSportBranches(@Query() query: ListPublicDirectoryDto) {
    return this.onboardingService.listPublicSportBranches(query);
  }

  @Get('affiliates-by-sport')
  listAffiliatesBySport(@Query() query: ListAffiliatesBySportDto) {
    return this.onboardingService.listPublicAffiliatesBySport(query);
  }
}
