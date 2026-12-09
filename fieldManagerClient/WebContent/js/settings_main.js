/*
This file is part of SMAP.

SMAP is free software: you can redistribute it and/or modify
it under the terms of the GNU General Public License as published by
the Free Software Foundation, either version 3 of the License, or
(at your option) any later version.

SMAP is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
GNU General Public License for more details.

You should have received a copy of the GNU General Public License
along with SMAP.  If not, see <http://www.gnu.org/licenses/>.

*/

/*
 * Purpose: Manage the panels that display graphs, maps etc of results data
 */

"use strict";

import { addHourglass, addLanguageOptions, displayAsImage, getAvailableTimeZones, enableDebugging, getFromLocalStorage, getLoggedInUser, handleLogout, htmlEncode, removeHourglass, setInLocalStorage, setupUserProfile, validateEmails } from "common";

const $ = window.$;
const localise = window.localise;
const globals = window.globals;
const moment = window.moment;


	var
		gGroups,
		gSmsType,
		gPanel,
		gCssFile,
		gInterfaces = [],
		gInterfaceIdx = -1,
		gCssOrgFile,
		gCssModal,
		gResetWebformPressed = false,
		page = 'settings',
		gNumbers;

	var limitTypes = [
		{
			id: 'o_translate_limit',
			name: 'translate',
			label: 'translate',
			default: 5000
		},
		{
			id: 'o_transcribe_limit',
			name: 'transcribe',
			label: 'transcribe',
			default: 250
		},
		{
			id: 'o_transcribe_medical_limit',
			name: 'transcribe_medical',
			label: 'transcribe_medical',
			default: 80
		},
		{
			id: 'o_rekognition_limit',
			name: 'rekognition',
			label: 'rekognition',
			default: 100
		},
		{
			id: 'o_sentiment_limit',
			name: 'sentiment',
			label: 'sentiment',
			default: 100
		},
		{
			id: 'o_submission_limit',
			name: 'submissions',
			label: 'submissions',
			default: 0
		}
		];

	$(document).ready(function() {

		setCustomUserMgmt();			// Apply custom javascript

		setTheme();
		localise.setlang();		// Localise HTML
		setupUserProfile();
		window.moment = moment;		// Make moment global for use by common.js
		enableDebugging();

		getSmsType();
		getLoggedInUser(userKnown, false, false, undefined, false,
			false, undefined, getServerDetails, undefined);
		getDeviceSettings();
		getEmailSettings();
		getWebformSettings();
		getAppearanceSettings();
		getSensitiveSettings();
		getAvailableTimeZones(function(timeZones) {
			showOtherTimeZones(timeZones);
			getOtherSettings();		// miscellaneous settings, needs the time zones loaded first
		});
		getOperationsSettings();	// operations monitor thresholds

		// Set up the tabs
		$('#appearanceTab a').on('click', function (e) {
			e.preventDefault();
			panelChange($(this), 'appearance');
		});
		$('#serverTab a').on('click',function (e) {
			e.preventDefault();
			panelChange($(this), 'server');
		});
		$('#organisationTab a').on('click',function (e) {
			e.preventDefault();
			panelChange($(this), 'organisation');
		});
		$('#deviceTab a').on('click',function (e) {
			e.preventDefault();
			panelChange($(this), 'device');
		});
		$('#webformTab a').on('click',function (e) {
			e.preventDefault();
			panelChange($(this), 'webform');
		});
		$('#sensitiveTab a').on('click',function (e) {
			e.preventDefault();
			panelChange($(this), 'sensitive');
		});
		$('#caseManagementTab a').on('click',function (e) {
			e.preventDefault();
			panelChange($(this), 'caseManagement');
		});
		$('#emailTab a').on('click',function (e) {
			e.preventDefault();
			panelChange($(this), 'email');
		});
		$('#interfacesTab a').on('click',function (e) {
			e.preventDefault();
			panelChange($(this), 'interfaces');
			getInterfaces();
		});
		$('#otherTab a').on('click',function (e) {
			e.preventDefault();
			panelChange($(this), 'other');
		});
		$('#operationsTab a').on('click',function (e) {
			e.preventDefault();
			panelChange($(this), 'operations');
		});

		// Copy user ident to email if it is a valid email
		$('#user_ident').blur(function(){
			var ident = $('#user_ident').val();

			if(validateEmails(ident)) {
				$('#user_email').val(ident);
			}

		});

		/*
		 * Setting organisation theme
		 */
		$('#change_banner_logo').change(function(){
			displayAsImage($(this)[0].files[0], $('#o_banner_logo')[0]);
		});
		$('#change_main_logo').change(function(){
			displayAsImage($(this)[0].files[0], $('#o_main_logo')[0]);
		});

		// Function to save server details
		$('#saveServer').click(function(e) {
			e.preventDefault();
			writeServerDetails();
		});

		// Show/hide S2S vs NTLM fields on auth type change
		$('#sp_auth_type').change(function() {
			spAuthTypeChanged($(this).val());
		});

		// Discover SharePoint realm from server URL
		$('#discoverRealm').click(function() {
			var url = $('#sp_url').val().trim();
			if(!url) {
				alert(localise.set["u_sp_url"] + " required");
				return;
			}
			addHourglass();
			$.ajax({
				url: "/surveyKPI/interfaces/sharepoint/realm",
				data: { url: url },
				dataType: 'json',
				cache: false,
				success: function(data) {
					removeHourglass();
					$('#sp_realm').val(data.realm);
				},
				error: function(xhr, textStatus, err) {
					removeHourglass();
					alert(localise.set["c_error"] + ": " + (xhr.responseText || err));
				}
			});
		});

		/*
		 * Set focus to first element on opening modals
		 */
		$('.modal').on('shown.bs.modal', function() {
			$(this).find('input[type=text],textarea,select').filter(':visible:first').focus();
		});

		$('#saveSensitive').click(function() {

			var sensitiveObj = {
				signature: $('#sens_sig').val()
			};

			var sensitiveString = JSON.stringify(sensitiveObj);
			$('.org_alert').hide();
			addHourglass();
			$.ajax({
				type: "POST",
				contentType: "application/x-www-form-urlencoded",
				cache: false,
				url: "/surveyKPI/organisationList/sensitive",
				data: { sensitive: sensitiveString },
				success: function(data, status) {
					removeHourglass();
					getSensitiveSettings();
					$('.org_alert').show().removeClass('alert-danger').addClass('alert-success').html(localise.set["msg_upd"]);
				},
				error: function(xhr, textStatus, err) {
					removeHourglass();

					if(xhr.readyState == 0 || xhr.status == 0) {
						$('.org_alert').show().removeClass('alert-danger').addClass('alert-success').html(localise.set["msg_upd"]);
						return;  // Not an error
					} else {
						var msg = xhr.responseText;
						$('.org_alert').show().removeClass('alert-success').addClass('alert-danger').html(localise.set["msg_err_upd"] + htmlEncode(msg));
					}
				}
			});
		});

		$('#saveOtherSettings').click(function() {

			var otherObj = {
				password_strength: $('#o_p_strength').val() || 0,
				timeZone: $('#o_tz').val(),
				locale: $('#o_language').val(),
				map_source: $('#o_map_source').val()
			};
			$('.otheroption').each(function() {
				otherObj[$(this).val()] = this.checked;
			});

			var otherString = JSON.stringify(otherObj);
			$('.org_alert').hide();
			addHourglass();
			$.ajax({
				type: "POST",
				contentType: "application/x-www-form-urlencoded",
				cache: false,
				url: "/surveyKPI/organisationList/other",
				data: { other: otherString },
				success: function(data, status) {
					removeHourglass();
					if(handleLogout(data)) {
						getOtherSettings();
						$('.org_alert').show().removeClass('alert-danger').addClass('alert-success').html(localise.set["msg_upd"]);
					}
				},
				error: function(xhr, textStatus, err) {
					removeHourglass();
					if(handleLogout(xhr.responseText)) {
						if(xhr.readyState == 0 || xhr.status == 0) {
							$('.org_alert').show().removeClass('alert-danger').addClass('alert-success').html(localise.set["msg_upd"]);
							return;  // Not an error
						} else {
							var msg = xhr.responseText;
							$('.org_alert').show().removeClass('alert-success').addClass('alert-danger').html(localise.set["msg_err_upd"] + htmlEncode(msg));
						}
					}
				}
			});
		});

		/*
		 * Save the settings that only an organisation administrator can change
		 */
		$('#saveOrganisationSettings').click(function() {

			var accessObj = {
				refresh_rate: parseInt($('#o_refresh_rate').val()) || 0,
				limits: {}
			};
			$('.accessoption').each(function() {
				accessObj[$(this).val()] = this.checked;
			});
			for(var i = 0; i < limitTypes.length; i++) {
				accessObj.limits[limitTypes[i].name] = parseInt($('#' + limitTypes[i].id).val()) || 0;
			}

			$('.org_alert').hide();
			addHourglass();
			$.ajax({
				type: "POST",
				contentType: "application/x-www-form-urlencoded",
				cache: false,
				url: "/surveyKPI/organisationList/access",
				data: { access: JSON.stringify(accessObj) },
				success: function(data) {
					removeHourglass();
					if(handleLogout(data)) {
						getAccessSettings();
						$('.org_alert').show().removeClass('alert-danger').addClass('alert-success').html(localise.set["msg_upd"]);
					}
				},
				error: function(xhr, textStatus, err) {
					removeHourglass();
					if(handleLogout(xhr.responseText)) {
						if(xhr.readyState == 0 || xhr.status == 0) {
							return;  // Not an error
						} else {
							$('.org_alert').show().removeClass('alert-success').addClass('alert-danger').html(localise.set["msg_err_upd"] + htmlEncode(xhr.responseText));
						}
					}
				}
			});
		});

		// Interfaces
		$('#addInterface').click(function() {
			openInterface(-1);
		});
		$('#int_type').change(function() {
			interfaceTypeChanged($(this).val());
		});
		$('#saveInterface').click(function() {
			saveInterface();
		});
		$('#interface_body').on('click', '.int_edit', function() {
			openInterface($(this).data('idx'));
		}).on('click', '.int_test', function() {
			testInterface(gInterfaces[$(this).data('idx')]);
		}).on('click', '.int_delete', function() {
			deleteInterface(gInterfaces[$(this).data('idx')]);
		});

		$('#saveOperationsSettings').click(function() {
			var opsObj = {
				staleIntervalDays: parseInt($('#ops_stale_days').val(), 10) || 14,
				trendDays: parseInt($('#ops_trend_days').val(), 10) || 30,
				ragAmberPct: parseFloat($('#ops_rag_amber').val()) || 0,
				ragRedPct: parseFloat($('#ops_rag_red').val()) || 0
			};
			$('.org_alert').hide();
			addHourglass();
			$.ajax({
				type: "POST",
				contentType: "application/x-www-form-urlencoded",
				cache: false,
				url: "/surveyKPI/ops/settings",
				data: { settings: JSON.stringify(opsObj) },
				success: function() {
					removeHourglass();
					$('.org_alert').show().removeClass('alert-danger').addClass('alert-success').html(localise.set["msg_upd"]);
				},
				error: function(xhr, textStatus, err) {
					removeHourglass();
					if(xhr.readyState == 0 || xhr.status == 0) {
						$('.org_alert').show().removeClass('alert-danger').addClass('alert-success').html(localise.set["msg_upd"]);
						return;
					}
					$('.org_alert').show().removeClass('alert-success').addClass('alert-danger').html(localise.set["msg_err_upd"] + htmlEncode(xhr.responseText));
				}
			});
		});

		/*
 		 * Respond to change on password profile combo
 		 */
		$('#s_email_type').change(function() {
			emailServerTypeChanged();
		});

		/*
		 * Respond to change on password profile combo
		 */
		$('#ft_login_policy1').change(function() {
			if($(this).val() === 'periodic') {
				$('.pw_timeout').removeClass("d-none").show();
			} else {
				$('.pw_timeout').hide();
			}
		});

		/*
		 * Respond to change on GeoPoly input method
		 */
		$('#ft_input_method').change(function() {
			if($(this).val() === 'auto') {
				$('.u_ft_im_auto').removeClass("d-none").show();
			} else {
				$('.u_ft_im_auto').hide();
			}
		});

		/*
		 * Save the device options
		 */
		$('#saveDevice').click(function() {
			var device = {},
				error = false,
				options=[],
				i;

			device.ft_send_location = $('#ft_send_location').val();
			device.ft_input_method = $('#ft_input_method').val();
			device.ft_im_ri = $('#ft_im_ri').val();
			device.ft_im_acc = $('#ft_im_acc').val();
			device.ft_send = $('#ft_send').val();
			device.ft_delete = $('#ft_delete').val();
			device.ft_backward_navigation = $('#ft_backward_navigation').val();
			device.ft_high_res_video = $('#ft_high_res_video').val();
			device.ft_navigation = $('#ft_navigation').val();
			device.ft_guidance = $('#ft_guidance').val();
			device.ft_image_size = $('#ft_image_size').val();

			device.ft_number_tasks = $('#ft_number_tasks').val();
			if(typeof device.ft_number_tasks === "undefined" || device.ft_number_tasks == '') {
				device.ft_number_tasks = 20;
			}

			var pw_policy1 = $('#ft_login_policy1').val();
			if(pw_policy1 === 'never') {
				device.ft_pw_policy = -1;
			} else if(pw_policy1 === 'always') {
				device.ft_pw_policy = 0;
			} else {
				device.ft_pw_policy = parseInt($('#ft_login_policy2').val());
				if(!Number.isInteger(device.ft_pw_policy) || device.ft_pw_policy <= 0) {
					alert(localise.set["msg_pe"]);
					return false;
				}
			}

			options = $(".devoption:checked").map(function(){
				return $(this).val();
			}).toArray();

			// Each devoption checkbox value is the name of the device setting it sets
			for(i = 0; i < options.length; i++) {
				device[options[i]] = true;
			}

			var deviceString = JSON.stringify(device);

			$('.org_alert').hide();
			addHourglass();
			$.ajax({
				type: 'POST',
				data: {settings: deviceString},
				cache: false,
				contentType: "application/x-www-form-urlencoded",
				url: "/surveyKPI/organisationList/device",
				success: function(data) {
					removeHourglass();
					if(handleLogout(data)) {
						$('.org_alert').show().removeClass('alert-danger').addClass('alert-success').html(localise.set["msg_upd"]);
						getDeviceSettings();
					}
				}, error: function(xhr, textStatus, err) {
					removeHourglass();
					if(xhr.readyState == 0 || xhr.status == 0) {
						return;  // Not an error
					} else {
						var msg = err;
						$('.org_alert').show().removeClass('alert-success').addClass('alert-danger').html(localise.set["msg_err_upd"] + htmlEncode(xhr.responseText));
					}
				}
			});

		});

		/*
         * Save the email options
         */
		$('#saveEmailSettings').click(function() {
			var email = {},
				error = false;

			email.admin_email = $('#o_admin_email').val();
			email.smtp_host = $('#o_smtp_host').val();
			email.email_domain = $('#o_email_domain').val();

			var eu = $('#o_email_user').val();      // avoid autofill
			if(eu === '-') {
				eu = undefined;
			}
			email.email_user = eu;

			email.email_password = $('#o_email_password').val();
			email.email_port = parseInt($('#o_email_port').val());
			email.default_email_content = $('#o_default_email_content').val();
			email.server_description = $('#o_server_description').val();

			var emailString = JSON.stringify(email);

			$('.org_alert').hide();
			addHourglass();
			$.ajax({
				type: 'POST',
				data: {settings: emailString},
				cache: false,
				contentType: "application/x-www-form-urlencoded",
				url: "/surveyKPI/organisationList/email",
				success: function(data, status) {
					removeHourglass();
					$('.org_alert').show().removeClass('alert-danger').addClass('alert-success').html(localise.set["msg_upd"]);
					getEmailSettings();
				}, error: function(xhr, textStatus, err) {
					removeHourglass();
					if(xhr.readyState == 0 || xhr.status == 0) {
						return;  // Not an error
					} else {
						var msg = err;
						$('.org_alert').show().removeClass('alert-success').addClass('alert-danger').html(localise.set["msg_err_upd"] + htmlEncode(xhr.responseText));
					}
				}
			});

		});

		/*
		 * Reset the webform options back to their defaults
		 */
		$('#resetWebform').click(function() {
			$('#wf_page_background').colorpicker('setValue', '#f0f0f0');
			$('#wf_paper_background').colorpicker('setValue', '#fff');
			$('#wf_footer_horizontal_offset').val(5);
			$('#wf_button_background_color').colorpicker('setValue', '#556B2F');
			$('#wf_button_text_color').colorpicker('setValue', '#fff');
			$('#wf_header_text_color').colorpicker('setValue', '#004200');
			$('#o_banner_logo').attr("src", "/images/smap_logo.png");
			$('.wfoption').each(function() {
				this.checked = false;
			});
			gResetWebformPressed = true;
		});

		/*
         * Save the webform options
         */
		$('#saveWebform').click(function() {
			var webform = {},
				error = false,
				options=[],
				i;

			webform.page_background_color = $('#wf_page_background').val();
			webform.button_background_color = $('#wf_button_background_color').val();
			webform.button_text_color = $('#wf_button_text_color').val();
			webform.header_text_color = $('#wf_header_text_color').val();
			webform.paper_background_color = $('#wf_paper_background').val();
			webform.footer_horizontal_offset = $('#wf_footer_horizontal_offset').val();
			webform.footer_horizontal_offset = webform.footer_horizontal_offset || 0;
			webform.resetPressed = gResetWebformPressed;

			var options = $(".wfoption:checked").map(function(){
				return $(this).val();
			}).toArray();

			for(i = 0; i < options.length; i++) {
				if(options[i] === "wf_hide_draft") {
					webform.wf_hide_draft = true;
				}
			}

			var webformString = JSON.stringify(webform);

			$('#webformSettings').val(webformString);
			var f = document.forms.namedItem("webformsave");
			var formData = new FormData(f);

			$('.org_alert').hide();
			addHourglass();
			$.ajax({
				type: 'POST',
				data: formData,
				cache: false,
				contentType: false,
				processData:false,
				url: "/surveyKPI/organisationList/webform",
				success: function(data, status) {
					removeHourglass();
					$('.org_alert').show().removeClass('alert-danger').addClass('alert-success').html(localise.set["msg_upd"]);
				}, error: function(xhr, textStatus, err) {
					removeHourglass();
					if(xhr.readyState == 0 || xhr.status == 0) {
						return;  // Not an error
					} else {
						var msg = err;
						$('.org_alert').show().removeClass('alert-success').addClass('alert-danger').html(localise.set["msg_err_upd"] + htmlEncode(xhr.responseText));
					}
				}
			});

		});

		/*
         * Save the appearance options
         */
		$('#saveAppearance').click(function() {
			var appearance = {
				set_as_theme: $('#app_set_as_theme').prop('checked'),
				navbar_color: $('#app_navbar_color').val(),
				navbar_text_color: $('#app_navbar_text_color').val(),
				css: $('#cssSelectOrg').val()
			};

			var appearanceString = JSON.stringify(appearance);

			$('#appearanceSettings').val(appearanceString);
			var f = document.forms.namedItem("appearancesave");
			var formData = new FormData(f);

			$('.org_alert').hide();
			addHourglass();
			$.ajax({
				type: 'POST',
				data: formData,
				cache: false,
				contentType: false,
				processData:false,
				url: "/surveyKPI/organisationList/appearance",
				success: function(data, status) {
					removeHourglass();
					gCssOrgFile = $('#cssSelectOrg').val();
					$('.my_org_alert').show().removeClass('alert-danger').addClass('alert-success').html(localise.set["msg_upd"]);
				}, error: function(xhr, textStatus, err) {
					removeHourglass();
					if(xhr.readyState == 0 || xhr.status == 0) {
						return;  // Not an error
					} else {
						var msg = err;
						$('.my_org_alert').show().removeClass('alert-success').addClass('alert-danger').html(localise.set["msg_err_upd"] + htmlEncode(xhr.responseText));
					}
				}
			});

		});
		// Disable style delete if style is set to none
		cssSelectChange();
		$('#cssSelect').change(function() {
			cssSelectChange();
		});
		cssSelectOrgChange();
		$('#cssSelectOrg').change(function() {
			cssSelectOrgChange();
		});

		/*
		 * Set up colour picker
		 */
		$('.colorpicker-component').colorpicker({
			format: 'hex'
		});

		$('input').focus(function() {
			$('.org_alert').hide();
		});

		// Set page defaults
		var currentTab = getFromLocalStorage("currentTab" + page);
		if(currentTab) {
			$(currentTab).trigger('click');
		}

		/*
         * Support deletion of a css file
         */
		$('#deleteCss').click(function() {
			deleteCss();
		});
		$('#deleteCssOrg').click(function() {
			deleteCss(globals.gOrgId);
		});

		/*
		 * Support uploading of a css file
		 */
		$('#uploadCss').click(function() {
			$('#cssUpload').val("");
			$('.load_file_alert').hide();
			gCssModal = "server";
			window.bsModalShow('#upload_css_popup');
		});

		$('#uploadCssOrg').click(function() {
			$('#cssUploadOrg').val("");
			$('.load_file_alert').hide();
			gCssModal = "org";
			window.bsModalShow('#upload_css_popup_org');
		});

		$('#cssSave, #cssSaveOrg').click(function(){
			let url = "/surveyKPI/css";
			let f;

			if(gCssModal === "server") {
				f = document.forms.namedItem("upload_css_form");
			} else {
				f = document.forms.namedItem("upload_css_form_org");
				url += "?org=true";
			}

			var formData = new FormData(f);
			addHourglass();
			$.ajax({
				type: "POST",
				data: formData,
				cache: false,
				contentType: false,
				processData:false,
				url: url,
				success: function(data, status) {
					removeHourglass();
					if(handleLogout(data)) {
						if (gCssModal === "server") {
							getCustomCss();
						} else {
							getCustomCssOrg();
						}
						window.bsModalHide('#upload_css_popup, #upload_css_popup_org');
					}
				},
				error: function(xhr, textStatus, err) {
					removeHourglass();
					var msg = htmlEncode(xhr.responseText);
					if(handleLogout(msg)) {
						if (msg && msg === "only csv") {
							msg = localise.set["t_efnl"] + " " + localise.set["msg_csv"];
						} else {
							msg = localise.set["t_efnl"] + " " + htmlEncode(xhr.responseText);
						}

						$('.load_file_alert').show().removeClass('alert-success').addClass('alert-danger').html(msg);
					}
				}
			});
		});

	});



	/*
	 * An integer field, the default when it is empty so 0 can still be set
	 */
	function intOr(val, dflt) {
		var v = parseInt(val, 10);
		return isNaN(v) ? dflt : v;
	}

	function deleteCss(org) {
		var url = "/surveyKPI/css/";
		if(org) {
			url += encodeURIComponent($('#cssSelectOrg').val());
			url += "?org=true";
		} else {
			url += encodeURIComponent($('#cssSelect').val());
		}

		addHourglass();
		$.ajax({
			type: "DELETE",
			cache: false,
			url: url,
			success: function(data, status) {
				removeHourglass();
				if(org) {
					getCustomCssOrg();
				} else {
					getCustomCss();
				}
				$('.org_alert, .my_org_alert').show().removeClass('alert-danger').addClass('alert-success').html(localise.set["c_success"]);
			},
			error: function(xhr, textStatus, err) {
				removeHourglass();
				var msg = htmlEncode(xhr.responseText);
				if(msg && msg === "only csv") {
					msg = localise.set["t_efnl"] + " " + localise.set["msg_csv"];
				} else {
					msg = localise.set["t_efnl"] + " " + htmlEncode(xhr.responseText);
				}

				$('.org_alert,.my_org_alert').show().removeClass('alert-success').addClass('alert-danger').html(msg);

			}
		});
	}

	/*
	 * Respond to change of cssSelect
	 */
	function cssSelectChange() {
		let val = $('#cssSelect').val();
		if(val === "_none") {
			$('#deleteCss').prop("disabled", true);
		} else {
			$('#deleteCss').prop("disabled", false);
		}
	}

	function cssSelectOrgChange() {
		let val = $('#cssSelectOrg').val();
		if(val === "_none") {
			$('#deleteCssOrg').prop("disabled", true);
		} else {
			$('#deleteCssOrg').prop("disabled", false);
		}
	}

	/*
	 * Respond to a panel being changed
	 * panelChange($(this), 'userPanel', 'usersTab');
	 */
	function panelChange($this, name) {
		gPanel = name;

		$('.org_alert').hide();
		window.bsTabShow($this);

		$(".usertab").hide();
		$('.panel' + name).show();
		$('#' + name + 'Panel').show();
		setInLocalStorage("currentTab" + page, '#' + name + 'Tab a');

	}

	function userKnown() {
		getGroups();
		if(globals.gIsOrgAdministrator) {
			getAccessSettings();
		}
		// Password strength is a security setting
		$('#o_p_strength').prop('disabled', !globals.gIsSecurityAdministrator);
		$('#o_p_strength_msg').toggleClass('d-none', !!globals.gIsSecurityAdministrator);
		if(globals.gIsServerOwner) {
			getCustomCss();
		}
		getCustomCssOrg();
		setLogos(globals.gOrgId);
	}

	function getServerDetails() {
		// Get the server details
		addHourglass();
		$.ajax({
			url: "/surveyKPI/server",
			dataType: 'json',
			cache: false,
			success: function(data) {
				removeHourglass();
				updateServerData(data);
			},
			error: function(xhr, textStatus, err) {
				removeHourglass();
				if(xhr.readyState == 0 || xhr.status == 0) {
					return;  // Not an error
				} else {
					alert(localise.set["c_error"] + ": " + err);
				}
			}
		});
	}

	function spAuthTypeChanged(authType) {
		if(authType === 'ntlm') {
			$('#sp_s2s_fields').hide();
			$('#sp_ntlm_fields').show();
		} else {
			$('#sp_s2s_fields').show();
			$('#sp_ntlm_fields').hide();
		}
	}

	function emailServerTypeChanged() {
		var emailType = $('#s_email_type').val();
		if(emailType === 'smtp') {
			$('.smtp').show();
			$('.awssdk').hide();
		} else {
			$('.smtp').hide();
			$('.awssdk').show();
		}
	}
	function getSmsType() {
		// Get the server details
		addHourglass();
		$.ajax({
			url: "/surveyKPI/server/sms",
			cache: false,
			success: function(data) {
				removeHourglass();
				gSmsType = data;
				if(gSmsType === "aws") {
					$('.awsSmsOnly').show();
				} else {
					$('.awsSmsOnly').hide();
				}
			},
			error: function(xhr, textStatus, err) {
				removeHourglass();
				if(xhr.readyState == 0 || xhr.status == 0) {
					return;  // Not an error
				} else {
					alert(localise.set["c_error"] + ": " + err);
				}
			}
		});
	}

	/*
	 * Populate the server tab
	 */
	function updateServerData(data) {
		$('#mapbox_key').val(data.mapbox_default);
		$('#google_key').val(data.google_key);
		$('#maptiler_key').val(data.maptiler_key);
		$('#vonage_application_id').val(data.vonage_application_id);
		$('#vonage_webhook_secret').val(data.vonage_webhook_secret);
		$('#turnstile_site_key').val(data.turnstile_site_key);
		$('#turnstile_secret_key').val(data.turnstile_secret_key);
		$('#s_email_type').val(data.email_type);
		$('#s_smtp_host').val(data.smtp_host);
		$('#s_aws_region').val(data.aws_region);
		$('#s_email_domain').val(data.email_domain);
		$('#s_email_user').val(data.email_user);
		$('#s_email_password').val(data.email_password);
		$('#s_email_port').val(data.email_port);
		$('#s_sms_url').val(data.sms_url);
		$('#s_wa_access_token').val(data.wa_access_token);
		$('#s_wa_app_secret').val(data.wa_app_secret);
		$('#s_wa_verify_token').val(data.wa_verify_token);
		$('#s_wa_api_version').val(data.wa_api_version);
		$('#s_ratelimit').val(data.ratelimit);
		$('#s_api_max_records').val(data.api_max_records);
		$('#s_p_strength').val(data.password_strength);
		$('#s_sec_mgr_del').prop('checked', data.sec_mgr_del);
		$('#s_keep_audit_years').val(data.keep_audit_years || 7);
		$('#s_keep_log_days').val(data.keep_log_days || 365);
		$('#s_keep_view_log_days').val(data.keep_view_log_days || 100);
		$('#s_keep_log_archive_years').val(typeof data.keep_log_archive_years === 'number' ? data.keep_log_archive_years : 7);
		$('#s_keep_trail_days').val(data.keep_trail_days || 100);
		$('#s_self_registration').prop('checked', data.self_registration);
		$('#s_mcp_enabled').prop('checked', data.mcp_enabled);
		$('#s_mcp_client_registration').val(data.mcp_client_registration || 'cimd+dcr');
		$('#s_mcp_max_rows').val(data.mcp_max_rows);
		$('#s_mcp_token_ttl').val(data.mcp_token_ttl);
		$('#s_mcp_allow_access').prop('checked', data.mcp_allow_access);
		gCssFile = data.css;

		emailServerTypeChanged();
	}

	/*
	 * Update the server with the server config
	 */
	function writeServerDetails() {

		var url = "/surveyKPI/server",
			server = {
				mapbox_default: $('#mapbox_key').val(),
				google_key: $('#google_key').val(),
				maptiler_key: $('#maptiler_key').val(),
				vonage_application_id: $('#vonage_application_id').val(),
				vonage_webhook_secret: $('#vonage_webhook_secret').val(),
				turnstile_site_key: $('#turnstile_site_key').val(),
				turnstile_secret_key: $('#turnstile_secret_key').val(),
				email_type: $('#s_email_type').val(),
				smtp_host: $('#s_smtp_host').val(),
				aws_region: $('#s_aws_region').val(),
				email_domain: $('#s_email_domain').val(),
				email_user: $('#s_email_user').val(),
				email_password: $('#s_email_password').val(),
				email_port: $('#s_email_port').val(),
				sms_url: $('#s_sms_url').val(),
				wa_access_token: $('#s_wa_access_token').val(),
				wa_app_secret: $('#s_wa_app_secret').val(),
				wa_verify_token: $('#s_wa_verify_token').val(),
				wa_api_version: $('#s_wa_api_version').val(),
				ratelimit: $('#s_ratelimit').val(),
				api_max_records: $('#s_api_max_records').val(),
				password_strength: $('#s_p_strength').val(),
				sec_mgr_del: $('#s_sec_mgr_del').prop('checked'),
				keep_audit_years: parseInt($('#s_keep_audit_years').val(), 10) || 7,
				keep_log_days: intOr($('#s_keep_log_days').val(), 365),
				keep_view_log_days: intOr($('#s_keep_view_log_days').val(), 100),
				keep_log_archive_years: intOr($('#s_keep_log_archive_years').val(), 7),
				keep_trail_days: intOr($('#s_keep_trail_days').val(), 100),
				self_registration: $('#s_self_registration').prop('checked'),
				mcp_enabled: $('#s_mcp_enabled').prop('checked'),
				mcp_client_registration: $('#s_mcp_client_registration').val(),
				mcp_max_rows: $('#s_mcp_max_rows').val() || 0,
				mcp_token_ttl: $('#s_mcp_token_ttl').val() || 3600,
				mcp_allow_access: $('#s_mcp_allow_access').prop('checked'),
				css: $('#cssSelect').val()
			};

		var serverString = JSON.stringify(server);

		$('.org_alert').hide();
		addHourglass();
		$.ajax({
			type: "POST",
			data: {settings: serverString},
			cache: false,
			contentType: "application/x-www-form-urlencoded",
			url: url,
			success: function (data) {
				removeHourglass();
				if(handleLogout(data)) {
					gCssFile = $('#cssSelect').val();
					$('.org_alert').show().removeClass('alert-danger').addClass('alert-success').html(localise.set["c_saved"]);
				}
			},
			error: function (xhr, textStatus, err) {
				removeHourglass();
				$('.org_alert').show().removeClass('alert-success').addClass('alert-danger').html(localise.set["t_ens"] + htmlEncode(xhr.responseText));

			}
		});
	}

	/*
	 * Get the list of available groups from the server
	 */
	function getGroups() {
		addHourglass();
		$.ajax({
			url: "/surveyKPI/groupList",
			dataType: 'json',
			cache: false,
			success: function(data) {
				removeHourglass();
				gGroups = data;
				updateGroupTable();
			},
			error: function(xhr, textStatus, err) {
				removeHourglass();
				if(xhr.readyState == 0 || xhr.status == 0) {
					return;  // Not an error
				} else {
					alert(localise.set["c_error"] + ": " + err);
				}
			}
		});
	}

	/*
	 * Update the group table with the current group list
	 */
	function updateGroupTable() {
		var $groupSelect = $('#group_name'),
			i,
			h = [],
			idx = -1;

		h[++idx] = '<option value="All">' + localise.set["c_all"] + '</option>';
		for(i = 0; i < gGroups.length; i++) {
			if((gGroups[i].id != globals.GROUP_ORG_ADMIN || globals.gIsOrgAdministrator) &&
				(gGroups[i].id != globals.GROUP_SECURITY || globals.gIsSecurityAdministrator || globals.gIsOrgAdministrator) &&
				(gGroups[i].id != globals.GROUP_ENTERPRISE || globals.gIsEnterpriseAdministrator) &&
				gGroups[i].id != globals.GROUP_OWNER
			) {
				h[++idx] = '<option value="';
				h[++idx] = gGroups[i].name;
				h[++idx] = '">';
				h[++idx] = localise.set[gGroups[i].name];
				h[++idx] = '</option>';
			}
		}
		$groupSelect.empty().append(h.join(''));
		$groupSelect.val("All");
	}

	/*
	 * Get the device settings
	 */
	function getDeviceSettings() {

		addHourglass();
		$.ajax({
			url: "/surveyKPI/organisationList/device",
			dataType: 'json',
			cache: false,
			success: function(device) {
				removeHourglass();

				if(handleLogout(device)) {
					// Each devoption checkbox value is the name of the device setting it shows
					$('.devoption').each(function () {
						this.checked = !!device[$(this).val()];
					});

					$('#ft_send').val(device.ft_send);
					$('#ft_send_location').val(device.ft_send_location);
					$('#ft_input_method').val(device.ft_input_method);
					$('#ft_im_ri').val(device.ft_im_ri);
					$('#ft_im_acc').val(device.ft_im_acc);
					$('#ft_delete').val(device.ft_delete);
					$('#ft_backward_navigation').val(device.ft_backward_navigation);
					$('#ft_high_res_video').val(device.ft_high_res_video);
					$('#ft_navigation').val(device.ft_navigation);
					$('#ft_guidance').val(device.ft_guidance);
					$('#ft_image_size').val(device.ft_image_size);
					$('#ft_number_tasks').val(device.ft_number_tasks);

					if (device.ft_pw_policy > 0) {
						$('#ft_login_policy1').val("periodic");
						$('#ft_login_policy2').val(device.ft_pw_policy);
						$('.pw_timeout').removeClass("d-none").show();
					} else {
						if (device.ft_pw_policy < 0) {
							$('#ft_login_policy1').val("never");
						} else {
							$('#ft_login_policy1').val("always");       // policy == 0
						}
						$('.pw_timeout').hide();
					}

					if (device.ft_input_method === 'auto') {
						$('.u_ft_im_auto').removeClass("d-none").show();
					}
				}
			},
			error: function(xhr, textStatus, err) {
				removeHourglass();
				if(xhr.readyState == 0 || xhr.status == 0) {
					return;  // Not an error
				} else {
					alert(localise.set["c_error"] + ": " + err);
				}
			}
		});
	}

	/*
     * Get the device settings
     */
	function getEmailSettings() {

		addHourglass();
		$.ajax({
			url: "/surveyKPI/organisationList/email",
			dataType: 'json',
			cache: false,
			success: function(org) {
				removeHourglass();

				$('#o_admin_email').val(org.admin_email);
				$('#o_smtp_host').val(org.smtp_host);
				$('#o_email_domain').val(org.email_domain);

				if(typeof org.email_user === "undefined" || org.email_user.trim() === '') {
					$('#o_email_user').val('-');
				} else {
					$('#o_email_user').val(org.email_user);
				}
				$('#o_email_password').val(org.email_password);
				$('#o_email_port').val(org.email_port);
				$('#o_default_email_content').val(org.default_email_content);
				$('#o_server_description').val(org.server_description);
			},
			error: function(xhr, textStatus, err) {
				removeHourglass();
				if(xhr.readyState == 0 || xhr.status == 0) {
					return;  // Not an error
				} else {
					alert(localise.set["c_error"] + ": " + err);
				}
			}
		});
	}

	/*
     * Get the webform settings that can be modified by an administrator settings
     */
	function getWebformSettings() {

		addHourglass();
		$.ajax({
			url: "/surveyKPI/organisationList/webform",
			dataType: 'json',
			cache: false,
			success: function(webform) {
				removeHourglass();

				$('.wfoption').each(function() {
					if($(this).val() === "wf_hide_draft") {
						this.checked = webform.wf_hide_draft;
					}
				});

				if(webform.page_background_color) {
					$('#wf_page_background').colorpicker('setValue', webform.page_background_color);
				} else {
					$('#wf_page_background').colorpicker('setValue', '#f0f0f0');
				}

				if(webform.paper_background_color) {
					$('#wf_paper_background').colorpicker('setValue', webform.paper_background_color);
				} else {
					$('#wf_paper_background').colorpicker('setValue', '#fff');
				}

				if(webform.button_background_color) {
					$('#wf_button_background_color').colorpicker('setValue', webform.button_background_color);
				} else {
					$('#wf_button_background_color').colorpicker('setValue', '#556B2F');
				}
				if(webform.button_text_color) {
					$('#wf_button_text_color').colorpicker('setValue', webform.button_text_color);
				} else {
					$('#wf_button_text_color').colorpicker('setValue', '#fff');
				}
				if(webform.header_text_color) {
					$('#wf_header_text_color').colorpicker('setValue', webform.header_text_color);
				} else {
					$('#wf_header_text_color').colorpicker('setValue', '#004200');
				}

				$('#wf_footer_horizontal_offset').val(webform.footer_horizontal_offset);

			},
			error: function(xhr, textStatus, err) {
				removeHourglass();
				if(xhr.readyState == 0 || xhr.status == 0) {
					return;  // Not an error
				} else {
					alert(localise.set["c_error"] + ": " + err);
				}
			}
		});
	}

	/*
     * Get the appearance settings that can be modified by an administrator settings
     */
	function getAppearanceSettings() {

		addHourglass();
		$.ajax({
			url: "/surveyKPI/organisationList/appearance",
			dataType: 'json',
			cache: false,
			success: function(appearance) {
				removeHourglass();

				$('#app_set_as_theme').prop('checked', appearance.set_as_theme);
				$('#app_navbar_color').colorpicker('setValue', appearance.navbar_color);
				$('#app_navbar_text_color').colorpicker('setValue', appearance.navbar_text_color);
				$('#cssSelectOrg').val(appearance.css);
				gCssOrgFile = appearance.css;

			},
			error: function(xhr, textStatus, err) {
				removeHourglass();
				if(xhr.readyState == 0 || xhr.status == 0) {
					return;  // Not an error
				} else {
					alert(localise.set["c_error"] + ": " + err);
				}
			}
		});
	}

	/*
	 * Get the sensitive question settings
	 */
	function getSensitiveSettings() {

		addHourglass();
		$.ajax({
			url: "/surveyKPI/organisationList/sensitive",
			dataType: 'json',
			cache: false,
			success: function(sensitive) {
				removeHourglass();
				$('#sens_sig').val(sensitive.signature);

			},
			error: function(xhr, textStatus, err) {
				removeHourglass();
				if(xhr.readyState == 0 || xhr.status == 0) {
					return;  // Not an error
				} else {
					alert(localise.set["c_error"] + ": " + err);
				}
			}
		});
	}

	/*
 * Get the sensitive question settings
 */
	function getOtherSettings() {

		addHourglass();
		$.ajax({
			url: "/surveyKPI/organisationList/other",
			dataType: 'json',
			cache: false,
			success: function(other) {
				removeHourglass();
				if(handleLogout(other)) {
					$('#o_p_strength').val(other.password_strength);
					$('#o_tz').val(other.timeZone || 'UTC');
					addLanguageOptions($('#o_language'), other.locale);
					$('#o_map_source').val(other.map_source);
					$('.otheroption').each(function() {
						this.checked = !!other[$(this).val()];
					});
				}
			},
			error: function(xhr, textStatus, err) {
				removeHourglass();
				if(handleLogout(xhr.responseText)) {
					if(xhr.readyState == 0 || xhr.status == 0) {
						return;  // Not an error
					} else {
						alert(localise.set["c_error"] + ": " + err);
					}
				}
			}
		});
	}

	function showOtherTimeZones(timeZones) {
		var h = [],
			idx = -1,
			i;

		for (i = 0; i < timeZones.length; i++) {
			h[++idx] = '<option value="';
			h[++idx] = htmlEncode(timeZones[i].id);
			h[++idx] = '">';
			h[++idx] = htmlEncode(timeZones[i].name);
			h[++idx] = '</option>';
		}
		$('#o_tz').empty().html(h.join(''));
	}

	/*
	 * Get the settings that only an organisation administrator can change
	 */
	function getAccessSettings() {

		addHourglass();
		$.ajax({
			url: "/surveyKPI/organisationList/access",
			dataType: 'json',
			cache: false,
			success: function(access) {
				removeHourglass();
				if(handleLogout(access)) {
					$('.accessoption').each(function() {
						this.checked = !!access[$(this).val()];
					});
					$('#o_refresh_rate').val(access.refresh_rate);
					showUsageLimits(access.limits);
					getCurrentResourceUsage(globals.gOrgId);
				}
			},
			error: function(xhr, textStatus, err) {
				removeHourglass();
				if(handleLogout(xhr.responseText)) {
					if(xhr.readyState == 0 || xhr.status == 0) {
						return;  // Not an error
					} else {
						alert(localise.set["c_error"] + ": " + err);
					}
				}
			}
		});
	}

	function showUsageLimits(limits) {
		var h = [],
			idx = -1,
			i;

		for (i = 0; i < limitTypes.length; i++) {
			h[++idx] = '<div class="form-group row">';
			h[++idx] = '<label for="';
			h[++idx] = limitTypes[i].id;
			h[++idx] = '" class="col-sm-4 control-label">';
			h[++idx] = localise.set[limitTypes[i].label];
			h[++idx] = '</label>';
			h[++idx] = '<div class="col-sm-4">';
			h[++idx] = '<input type="number" min="0" id="';
			h[++idx] = limitTypes[i].id;
			h[++idx] = '" class="form-control">';
			h[++idx] = '</div>';
			h[++idx] = '<div class="col-sm-4">';
			h[++idx] = '<p id="';
			h[++idx] = limitTypes[i].id + "_i";
			h[++idx] = '"></p>';
			h[++idx] = '</div>';
			h[++idx] = '</div>';
		}
		$('#usageLimitsHere').empty().html(h.join(''));

		for (i = 0; i < limitTypes.length; i++) {
			var val = (limits && typeof limits[limitTypes[i].name] !== "undefined") ? limits[limitTypes[i].name] : limitTypes[i].default;
			$('#' + limitTypes[i].id).val(val);
		}
	}

	/*
	 * Get the usage of protected resources
	 */
	function getCurrentResourceUsage(oId) {

		addHourglass();
		$.ajax({
			url: "/surveyKPI/organisationList/usage/" + oId,
			dataType: 'json',
			cache: false,
			success: function(data) {
				removeHourglass();
				if(handleLogout(data)) {
					for(var i = 0; i < limitTypes.length; i++ ) {
						var val = localise.set["c_current"] + ": ";
						val += data[limitTypes[i].name] || 0;
						val += " (";
						val += localise.set[limitTypes[i].name + "_i"];
						val += ")";
						$("#" + limitTypes[i].id + "_i").text(val);
					}
				}
			},
			error: function(xhr, textStatus, err) {
				removeHourglass();
				if(handleLogout(xhr.responseText)) {
					if(xhr.readyState == 0 || xhr.status == 0) {
						return;  // Not an error
					} else {
						alert(localise.set["c_error"] + ": " + err);
					}
				}
			}
		});
	}

	/*
	 * Get the Operations Monitor settings
	 */
	/*
	 * Interfaces: the organisation's connections to other systems
	 * Everything shown comes from the server or the user, so it is written with text() or encoded
	 */
	function getInterfaces() {

		addHourglass();
		$.ajax({
			url: "/surveyKPI/interfaces",
			dataType: 'json',
			cache: false,
			success: function(data) {
				removeHourglass();
				if(handleLogout(data)) {
					gInterfaces = data || [];
					showInterfaces();
				}
			},
			error: function(xhr, textStatus, err) {
				removeHourglass();
				if(handleLogout(xhr.responseText)) {
					if(xhr.readyState == 0 || xhr.status == 0) {
						return;  // Not an error
					} else {
						alert(localise.set["c_error"] + ": " + err);
					}
				}
			}
		});
	}

	function showInterfaces() {
		var $body = $('#interface_body').empty();
		for(var i = 0; i < gInterfaces.length; i++) {
			var item = gInterfaces[i];
			var $tr = $('<tr>').appendTo($body);
			$('<td>').text(item.name).appendTo($tr);
			$('<td>').text(interfaceTypeName(item.type)).appendTo($tr);
			$('<td>').text(item.enabled ? localise.set["c_yes"] : localise.set["c_no"]).appendTo($tr);
			$('<td>').text(item.last_test_result
				? item.last_test_result + (item.last_tested ? ' (' + item.last_tested + ')' : '')
				: '-').appendTo($tr);
			var $td = $('<td class="text-end text-nowrap">').appendTo($tr);
			$('<button type="button" class="btn btn-sm btn-secondary int_test me-1">')
				.attr('data-idx', i).text(localise.set["c_test"]).appendTo($td);
			$('<button type="button" class="btn btn-sm btn-info int_edit me-1">')
				.attr('data-idx', i).text(localise.set["c_edit"]).appendTo($td);
			var $del = $('<button type="button" class="btn btn-sm btn-danger int_delete">')
				.attr('data-idx', i).text(localise.set["c_delete"]).appendTo($td);
			if(item.in_use) {
				$del.prop('disabled', true).attr('title', localise.set["u_int_in_use"]);
			}
		}
	}

	function interfaceTypeName(type) {
		if(type === 'sharepoint') {
			return localise.set["u_sharepoint"];
		} else if(type === 'dhis2') {
			return localise.set["c_dhis2"];
		} else if(type === 'wfp_gateway') {
			return localise.set["u_wfp_gateway"];
		}
		return type;
	}

	function interfaceTypeChanged(type) {
		$('.int_fields').hide();
		$('.int_' + type).show();
	}

	/*
	 * Open the editor.  idx -1 for a new interface
	 */
	function openInterface(idx) {
		var item = idx >= 0 ? gInterfaces[idx] : {type: 'sharepoint', name: '', enabled: true, config: {}, secrets: {}};
		var c = item.config || {};
		var sec = item.secrets || {};

		gInterfaceIdx = idx;
		$('#int_popup_alert').hide();
		$('#int_type').val(item.type).prop('disabled', idx >= 0);
		$('#int_name').val(item.name).prop('disabled', !!item.in_use);
		$('#int_enabled').prop('checked', item.enabled);

		$('#sp_url').val(c.url || '');
		var authType = c.auth_type || 's2s';
		$('#sp_auth_type').val(authType);
		spAuthTypeChanged(authType);
		$('#sp_client_id').val(c.client_id || '');
		$('#sp_realm').val(c.realm || '');
		$('#sp_domain').val(c.domain || '');
		$('#sp_username').val(c.username || '');
		$('#sp_cert_pem').val(sec.cert_pem || '');		// A placeholder when one is stored
		$('#sp_password').val(sec.password || '');

		$('#dh_base_url').val(c.base_url || '');
		$('#dh_api_version').val(c.api_version || '');
		$('#dh_api_token').val(sec.api_token || '');

		$('#wfp_env').val(c.env || 'dev');
		$('#wfp_country').val(c.country || '');
		$('#wfp_country_id').val(c.country_id || '');
		$('#wfp_agency').val(c.agency || '');
		$('#wfp_api_base').val(c.api_base || '');
		$('#wfp_token_url').val(c.token_url || '');
		$('#wfp_client_id').val(c.client_id || '');
		$('#wfp_scope').val(c.scope || '');
		$('#wfp_event_url').val(c.event_url || '');
		$('#wfp_client_secret').val(sec.client_secret || '');

		interfaceTypeChanged(item.type);
		window.bsModalShow('#interfacePopup');
	}

	function saveInterface() {

		var type = $('#int_type').val();
		var item = {
			type: type,
			name: $('#int_name').val().trim(),
			enabled: $('#int_enabled').prop('checked'),
			config: {},
			secrets: {}
		};
		if(type === 'sharepoint') {
			item.config = {
				url: $('#sp_url').val().trim(),
				auth_type: $('#sp_auth_type').val(),
				client_id: $('#sp_client_id').val().trim(),
				realm: $('#sp_realm').val().trim(),
				domain: $('#sp_domain').val().trim(),
				username: $('#sp_username').val().trim()
			};
			item.secrets = {
				cert_pem: $('#sp_cert_pem').val(),
				password: $('#sp_password').val()
			};
		} else if(type === 'dhis2') {
			item.config = {
				base_url: $('#dh_base_url').val().trim(),
				api_version: $('#dh_api_version').val().trim()
			};
			item.secrets = {
				api_token: $('#dh_api_token').val().trim()
			};
		} else if(type === 'wfp_gateway') {
			item.config = {
				env: $('#wfp_env').val(),
				country: $('#wfp_country').val().trim(),
				country_id: $('#wfp_country_id').val().trim(),
				agency: $('#wfp_agency').val().trim(),
				api_base: $('#wfp_api_base').val().trim(),
				token_url: $('#wfp_token_url').val().trim(),
				client_id: $('#wfp_client_id').val().trim(),
				scope: $('#wfp_scope').val().trim(),
				event_url: $('#wfp_event_url').val().trim()
			};
			item.secrets = {
				client_secret: $('#wfp_client_secret').val()
			};
		}

		var existing = gInterfaceIdx >= 0 ? gInterfaces[gInterfaceIdx] : undefined;
		$('#int_popup_alert').hide();
		addHourglass();
		$.ajax({
			type: existing ? 'PUT' : 'POST',
			url: "/surveyKPI/interfaces" + (existing ? '/' + encodeURIComponent(existing.id) : ''),
			contentType: 'application/json',
			data: JSON.stringify(item),
			success: function(data) {
				removeHourglass();
				if(handleLogout(data)) {
					window.bsModalHide('#interfacePopup');
					getInterfaces();
				}
			},
			error: function(xhr) {
				removeHourglass();
				if(handleLogout(xhr.responseText)) {
					$('#int_popup_alert').text(localise.set["msg_err_upd"] + (xhr.responseText || '')).show();
				}
			}
		});
	}

	function deleteInterface(item) {
		if(!item || !confirm(localise.set["msg_confirm_del"] + ' ' + item.name + '?')) {
			return;
		}
		$('.org_alert').hide();
		addHourglass();
		$.ajax({
			type: 'DELETE',
			url: "/surveyKPI/interfaces/" + encodeURIComponent(item.id),
			success: function(data) {
				removeHourglass();
				if(handleLogout(data)) {
					getInterfaces();
				}
			},
			error: function(xhr) {
				removeHourglass();
				if(handleLogout(xhr.responseText)) {
					$('.org_alert').show().removeClass('alert-success').addClass('alert-danger')
						.text(localise.set["msg_err_del"] + (xhr.responseText || ''));
				}
			}
		});
	}

	function testInterface(item) {
		if(!item) {
			return;
		}
		$('#int_test_result').empty();
		addHourglass();
		$.ajax({
			type: 'POST',
			url: "/surveyKPI/interfaces/" + encodeURIComponent(item.id) + "/test",
			dataType: 'json',
			success: function(t) {
				removeHourglass();
				if(handleLogout(t)) {
					var $out = $('#int_test_result');
					$('<h6>').text(item.name).appendTo($out);
					if(t.dhis2) {
						showDhis2TestResult(t.dhis2);
					} else {
						$('<div class="alert">').addClass(t.ok ? 'alert-success' : 'alert-danger')
							.text(t.summary || '').appendTo($out);
					}
					getInterfaces();		// The result is stored against the interface
				}
			},
			error: function(xhr) {
				removeHourglass();
				if(handleLogout(xhr.responseText)) {
					$('<div class="alert alert-danger">').text(xhr.responseText || localise.set["msg_err_dh_test"])
						.appendTo($('#int_test_result'));
				}
			}
		});
	}

	/*
	 * A connection can be reachable and authenticated and still be unable to write anything, so
	 * the warnings matter as much as the version
	 */
	function showDhis2TestResult(t) {

		var $out = $('#int_test_result');

		if(!t.reachable) {
			$('<div class="alert alert-danger">').text(
				localise.set["msg_err_dh_test"] + (t.error ? ': ' + t.error : '')).appendTo($out);
		} else if(!t.authenticated) {
			$('<div class="alert alert-danger">').text(t.error || '').appendTo($out);
		} else {
			$('<div class="alert alert-success">').text('DHIS2 ' + (t.version || '?')).appendTo($out);

			var $dl = $('<dl class="row">').appendTo($out);
			if(t.system_name) {
				$('<dt class="col-sm-5">').text(localise.set["c_name"]).appendTo($dl);
				$('<dd class="col-sm-7">').text(t.system_name).appendTo($dl);
			}
			if(t.database_name) {
				$('<dt class="col-sm-5">').text('Database').appendTo($dl);
				$('<dd class="col-sm-7">').text(t.database_name).appendTo($dl);
			}
			if(t.username) {
				$('<dt class="col-sm-5">').text(localise.set["u_dh_user"]).appendTo($dl);
				$('<dd class="col-sm-7">').text(t.username).appendTo($dl);
			}
			$('<dt class="col-sm-5">').text(localise.set["u_dh_capture_ou"]).appendTo($dl);
			$('<dd class="col-sm-7">').text(t.capture_org_units).appendTo($dl);
		}

		if(t.warnings && t.warnings.length > 0) {
			for(var i = 0; i < t.warnings.length; i++) {
				$('<div class="alert alert-warning">').text(t.warnings[i]).appendTo($out);
			}
		}
	}

	function getOperationsSettings() {

		addHourglass();
		$.ajax({
			url: "/surveyKPI/ops/settings",
			dataType: 'json',
			cache: false,
			success: function(s) {
				removeHourglass();
				$('#ops_stale_days').val(s.staleIntervalDays);
				$('#ops_trend_days').val(s.trendDays);
				$('#ops_rag_amber').val(s.ragAmberPct);
				$('#ops_rag_red').val(s.ragRedPct);
			},
			error: function(xhr, textStatus, err) {
				removeHourglass();
				if(xhr.readyState == 0 || xhr.status == 0) {
					return;  // Not an error
				} else {
					alert(localise.set["c_error"] + ": " + err);
				}
			}
		});
	}

	/*
	 * Get the available custom css files
	 */
	function getCustomCss() {
		addHourglass();
		$.ajax({
			url: "/surveyKPI/css",
			dataType: 'json',
			cache: false,
			success: function(data) {
				removeHourglass();
				showCssNames(data);
			},
			error: function(xhr, textStatus, err) {
				removeHourglass();
				if(xhr.readyState == 0 || xhr.status == 0) {
					return;  // Not an error
				} else {
					alert(localise.set["c_error"] + ": " + err);
				}
			}
		});
	}

	/*
     * Get the available custom css files for an organisation
     */
	function getCustomCssOrg() {
		addHourglass();
		$.ajax({
			url: "/surveyKPI/css?org=true",
			dataType: 'json',
			cache: false,
			success: function(data) {
				removeHourglass();
				showCssOrgNames(data);
			},
			error: function(xhr, textStatus, err) {
				removeHourglass();
				if(xhr.readyState == 0 || xhr.status == 0) {
					return;  // Not an error
				} else {
					alert(localise.set["c_error"] + ": " + err);
				}
			}
		});
	}

	function showCssNames(names) {
		let $elem = $('#cssSelect'),
			h = [],
			idx = -1;

		h[++idx] = '<option value="_none">';
		h[++idx] = localise.set["c_none"];
		h[++idx] = '</option>';

		if(names && names.length > 0) {
			for (let i = 0; i < names.length; i++) {
				h[++idx] = '<option value="';
				h[++idx] = htmlEncode(names[i]);
				h[++idx] = '">';
				h[++idx] = htmlEncode(names[i]);
				h[++idx] = '</option>';
			}
		}
		$elem.html(h.join(''));
		if(!gCssFile || gCssFile === '') {
			gCssFile = '_none';
		}
		$elem.val(gCssFile);
		cssSelectChange();

	}

	function showCssOrgNames(names) {
		let $elem = $('#cssSelectOrg'),
			h = [],
			idx = -1;

		h[++idx] = '<option value="_none">';
		h[++idx] = localise.set["c_none"];
		h[++idx] = '</option>';

		if(names && names.length > 0) {
			for (let i = 0; i < names.length; i++) {
				h[++idx] = '<option value="';
				h[++idx] = htmlEncode(names[i]);
				h[++idx] = '">';
				h[++idx] = htmlEncode(names[i]);
				h[++idx] = '</option>';
			}
		}
		$elem.html(h.join(''));
		if(!gCssOrgFile || gCssOrgFile === '') {
			gCssOrgFile = '_none';
		}
		$elem.val(gCssOrgFile);
		cssSelectOrgChange();

	}

	function setLogos(orgId) {
		var d = new Date();
		$('#o_banner_logo').attr("src", "/surveyKPI/file/bannerLogo/organisation?settings=true&org=" + orgId + "&" + d.valueOf());
		$('#o_main_logo').attr("src", "/surveyKPI/file/mainLogo/organisation?settings=true&org=" + orgId + "&" + d.valueOf());
	}
