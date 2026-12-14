/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as adoptionFollowups from "../adoptionFollowups.js";
import type * as adoptions from "../adoptions.js";
import type * as appointments from "../appointments.js";
import type * as audit from "../audit.js";
import type * as auth from "../auth.js";
import type * as bairros from "../bairros.js";
import type * as bootstrap from "../bootstrap.js";
import type * as calendar from "../calendar.js";
import type * as castration from "../castration.js";
import type * as crons from "../crons.js";
import type * as demoSeed from "../demoSeed.js";
import type * as demoSeedData from "../demoSeedData.js";
import type * as devSeeds from "../devSeeds.js";
import type * as dogPhotos from "../dogPhotos.js";
import type * as dogs from "../dogs.js";
import type * as domain_entities_Dog from "../domain/entities/Dog.js";
import type * as domain_entities_Organization from "../domain/entities/Organization.js";
import type * as domain_entities_Person from "../domain/entities/Person.js";
import type * as domain_validation_DataValidator from "../domain/validation/DataValidator.js";
import type * as domain_validation_dogDataValidator from "../domain/validation/dogDataValidator.js";
import type * as domain_validation_organizationDataValidator from "../domain/validation/organizationDataValidator.js";
import type * as domain_validation_personDataValidator from "../domain/validation/personDataValidator.js";
import type * as domain_valueObjects_Address from "../domain/valueObjects/Address.js";
import type * as domain_valueObjects_BrandColor from "../domain/valueObjects/BrandColor.js";
import type * as domain_valueObjects_Cep from "../domain/valueObjects/Cep.js";
import type * as domain_valueObjects_Cnpj from "../domain/valueObjects/Cnpj.js";
import type * as domain_valueObjects_Cpf from "../domain/valueObjects/Cpf.js";
import type * as domain_valueObjects_Email from "../domain/valueObjects/Email.js";
import type * as domain_valueObjects_Microchip from "../domain/valueObjects/Microchip.js";
import type * as domain_valueObjects_Phone from "../domain/valueObjects/Phone.js";
import type * as domain_valueObjects_Rg from "../domain/valueObjects/Rg.js";
import type * as domain_valueObjects_Slug from "../domain/valueObjects/Slug.js";
import type * as domain_valueObjects_index from "../domain/valueObjects/index.js";
import type * as domainValidators from "../domainValidators.js";
import type * as e2eAccount from "../e2eAccount.js";
import type * as e2eSeed from "../e2eSeed.js";
import type * as emails from "../emails.js";
import type * as errors from "../errors.js";
import type * as exports from "../exports.js";
import type * as http from "../http.js";
import type * as isolationContract from "../isolationContract.js";
import type * as lib_adoptionFollowups from "../lib/adoptionFollowups.js";
import type * as lib_adoptions from "../lib/adoptions.js";
import type * as lib_auth from "../lib/auth.js";
import type * as lib_csv from "../lib/csv.js";
import type * as lib_dogs from "../lib/dogs.js";
import type * as lib_emailConfig from "../lib/emailConfig.js";
import type * as lib_memberships from "../lib/memberships.js";
import type * as lib_nfe from "../lib/nfe.js";
import type * as lib_notifications from "../lib/notifications.js";
import type * as lib_occurrences from "../lib/occurrences.js";
import type * as lib_ocr from "../lib/ocr.js";
import type * as lib_orgFunctions from "../lib/orgFunctions.js";
import type * as lib_organizationPurges from "../lib/organizationPurges.js";
import type * as lib_organizations from "../lib/organizations.js";
import type * as lib_pagination from "../lib/pagination.js";
import type * as lib_people from "../lib/people.js";
import type * as lib_personDogHistory from "../lib/personDogHistory.js";
import type * as lib_privateFiles from "../lib/privateFiles.js";
import type * as lib_reportLabels from "../lib/reportLabels.js";
import type * as lib_rowLevelSecurity from "../lib/rowLevelSecurity.js";
import type * as lib_storage from "../lib/storage.js";
import type * as lib_tokens from "../lib/tokens.js";
import type * as notifications from "../notifications.js";
import type * as occurrenceTypes from "../occurrenceTypes.js";
import type * as occurrences from "../occurrences.js";
import type * as ocr from "../ocr.js";
import type * as ocrInternals from "../ocrInternals.js";
import type * as ocrRecognize from "../ocrRecognize.js";
import type * as organization from "../organization.js";
import type * as people from "../people.js";
import type * as permissionTemplates from "../permissionTemplates.js";
import type * as permissions from "../permissions.js";
import type * as platform from "../platform.js";
import type * as publicReports from "../publicReports.js";
import type * as reports from "../reports.js";
import type * as rescues from "../rescues.js";
import type * as search from "../search.js";
import type * as seeds from "../seeds.js";
import type * as services from "../services.js";
import type * as storage from "../storage.js";
import type * as supplies from "../supplies.js";
import type * as testFixtures from "../testFixtures.js";
import type * as testHelpers from "../testHelpers.js";
import type * as users from "../users.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  adoptionFollowups: typeof adoptionFollowups;
  adoptions: typeof adoptions;
  appointments: typeof appointments;
  audit: typeof audit;
  auth: typeof auth;
  bairros: typeof bairros;
  bootstrap: typeof bootstrap;
  calendar: typeof calendar;
  castration: typeof castration;
  crons: typeof crons;
  demoSeed: typeof demoSeed;
  demoSeedData: typeof demoSeedData;
  devSeeds: typeof devSeeds;
  dogPhotos: typeof dogPhotos;
  dogs: typeof dogs;
  "domain/entities/Dog": typeof domain_entities_Dog;
  "domain/entities/Organization": typeof domain_entities_Organization;
  "domain/entities/Person": typeof domain_entities_Person;
  "domain/validation/DataValidator": typeof domain_validation_DataValidator;
  "domain/validation/dogDataValidator": typeof domain_validation_dogDataValidator;
  "domain/validation/organizationDataValidator": typeof domain_validation_organizationDataValidator;
  "domain/validation/personDataValidator": typeof domain_validation_personDataValidator;
  "domain/valueObjects/Address": typeof domain_valueObjects_Address;
  "domain/valueObjects/BrandColor": typeof domain_valueObjects_BrandColor;
  "domain/valueObjects/Cep": typeof domain_valueObjects_Cep;
  "domain/valueObjects/Cnpj": typeof domain_valueObjects_Cnpj;
  "domain/valueObjects/Cpf": typeof domain_valueObjects_Cpf;
  "domain/valueObjects/Email": typeof domain_valueObjects_Email;
  "domain/valueObjects/Microchip": typeof domain_valueObjects_Microchip;
  "domain/valueObjects/Phone": typeof domain_valueObjects_Phone;
  "domain/valueObjects/Rg": typeof domain_valueObjects_Rg;
  "domain/valueObjects/Slug": typeof domain_valueObjects_Slug;
  "domain/valueObjects/index": typeof domain_valueObjects_index;
  domainValidators: typeof domainValidators;
  e2eAccount: typeof e2eAccount;
  e2eSeed: typeof e2eSeed;
  emails: typeof emails;
  errors: typeof errors;
  exports: typeof exports;
  http: typeof http;
  isolationContract: typeof isolationContract;
  "lib/adoptionFollowups": typeof lib_adoptionFollowups;
  "lib/adoptions": typeof lib_adoptions;
  "lib/auth": typeof lib_auth;
  "lib/csv": typeof lib_csv;
  "lib/dogs": typeof lib_dogs;
  "lib/emailConfig": typeof lib_emailConfig;
  "lib/memberships": typeof lib_memberships;
  "lib/nfe": typeof lib_nfe;
  "lib/notifications": typeof lib_notifications;
  "lib/occurrences": typeof lib_occurrences;
  "lib/ocr": typeof lib_ocr;
  "lib/orgFunctions": typeof lib_orgFunctions;
  "lib/organizationPurges": typeof lib_organizationPurges;
  "lib/organizations": typeof lib_organizations;
  "lib/pagination": typeof lib_pagination;
  "lib/people": typeof lib_people;
  "lib/personDogHistory": typeof lib_personDogHistory;
  "lib/privateFiles": typeof lib_privateFiles;
  "lib/reportLabels": typeof lib_reportLabels;
  "lib/rowLevelSecurity": typeof lib_rowLevelSecurity;
  "lib/storage": typeof lib_storage;
  "lib/tokens": typeof lib_tokens;
  notifications: typeof notifications;
  occurrenceTypes: typeof occurrenceTypes;
  occurrences: typeof occurrences;
  ocr: typeof ocr;
  ocrInternals: typeof ocrInternals;
  ocrRecognize: typeof ocrRecognize;
  organization: typeof organization;
  people: typeof people;
  permissionTemplates: typeof permissionTemplates;
  permissions: typeof permissions;
  platform: typeof platform;
  publicReports: typeof publicReports;
  reports: typeof reports;
  rescues: typeof rescues;
  search: typeof search;
  seeds: typeof seeds;
  services: typeof services;
  storage: typeof storage;
  supplies: typeof supplies;
  testFixtures: typeof testFixtures;
  testHelpers: typeof testHelpers;
  users: typeof users;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
